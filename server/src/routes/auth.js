import { Router } from 'express'
import crypto from 'node:crypto'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { authClient } from '../lib/authClient.js'
import { wrap, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { siteUrl } from '../lib/site.js'
import { loginWithPassword, isReservedEmail } from '../lib/login.js'
import { mfa } from '../lib/security.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30 })

r.post('/login', authLimiter, wrap(async (req, res) => {
  res.json(await loginWithPassword(req.body?.email, req.body?.password))
}))

r.post('/register', authLimiter, wrap(async (req, res) => {
  const { full_name, email, password } = req.body || {}
  if (!email?.trim() || !password) return bad(res, 'Email and password are required')
  if (String(password).length < 6) return bad(res, 'Password must be at least 6 characters')
  if (isReservedEmail(email)) return bad(res, 'This email address is reserved. Please use a different one.', 400)
  const normEmail = email.trim().toLowerCase()

  const { data, error } = await db.auth.admin.createUser({ email: normEmail, password, email_confirm: true, user_metadata: { full_name: full_name?.trim() } })
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return bad(res, 'An account with this email already exists. Try signing in.', 409)
    return bad(res, error.message || 'Registration failed', 400)
  }
  await db.from('profiles').upsert({ id: data.user.id, full_name: full_name?.trim() || null, email: normEmail, role: 'client' })

  // Sign them in straight away (throwaway client, so the shared client is never affected)
  const s = await authClient().auth.signInWithPassword({ email: normEmail, password })
  const profile = { id: data.user.id, full_name: full_name?.trim() || null, role: 'client', email: normEmail }
  res.status(201).json({
    ok: true, user: data.user, profile,
    token: s.data?.session?.access_token || signToken({ id: data.user.id, email: normEmail, full_name, role: 'client' }),
    refresh_token: s.data?.session?.refresh_token,
  })
}))

// Sessions from Supabase last about an hour: the site swaps the refresh token for a new one.
r.post('/refresh', authLimiter, wrap(async (req, res) => {
  const rt = req.body?.refresh_token
  if (!rt) return bad(res, 'Missing refresh token', 400)
  const { data, error } = await authClient().auth.refreshSession({ refresh_token: rt })
  if (error || !data.session) return bad(res, 'Session expired, please sign in again', 401)
  res.json({ token: data.session.access_token, refresh_token: data.session.refresh_token })
}))

// Google sign-in: direct Google OAuth flow (matching client redirect URI /api/auth/google/callback)
const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const googleRedirectUri = (req) => `${siteUrl(req)}/api/auth/google/callback`

r.get('/google', (req, res) => {
  if (!googleReady()) {
    const base = process.env.SUPABASE_URL
    if (!base) return res.status(503).send('Google sign-in is not configured')
    const redirectTo = `${siteUrl(req)}/auth/callback`
    return res.redirect(`${base}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`)
  }

  const from = req.query.from || '/dashboard'
  const state = Buffer.from(JSON.stringify({ from: from.startsWith('/') ? from : '/dashboard' })).toString('base64url')
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID)
  url.searchParams.set('redirect_uri', googleRedirectUri(req))
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', state)
  url.searchParams.set('prompt', 'select_account')
  res.redirect(url.toString())
})

r.get('/google/callback', async (req, res) => {
  const fail = (msg) => res.redirect(`${siteUrl(req)}/login?error=${encodeURIComponent(msg)}`)
  if (!googleReady()) return fail('Google sign-in is not configured.')
  if (!req.query.code) return fail('Google sign-in was cancelled.')

  let from = '/dashboard'
  try {
    const parsed = JSON.parse(Buffer.from(String(req.query.state || ''), 'base64url').toString())
    if (typeof parsed.from === 'string' && parsed.from.startsWith('/')) from = parsed.from
  } catch {}

  try {
    // 1) Exchange code for tokens with Google
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(req),
        grant_type: 'authorization_code',
      }),
    })
    const tokens = await tokenRes.json()
    if (!tokens.id_token) return fail(tokens.error_description || tokens.error || 'Could not complete Google sign-in.')

    // 2) Get user info from Google
    const infoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${tokens.id_token}`)
    const info = await infoRes.json()
    if (!info.email) return fail('Google did not share an email address.')
    // The ID token must have been issued to this app, and Google must have verified the address.
    if (info.aud !== process.env.GOOGLE_CLIENT_ID) return fail('Google sign-in could not be verified.')
    if (String(info.email_verified) !== 'true') return fail('Please verify your Google email address first.')

    const email = String(info.email).toLowerCase().trim()
    const fullName = info.name || email.split('@')[0]
    const isAdmin = email === process.env.ADMIN_EMAIL?.toLowerCase().trim()

    // 3) Find or create user in Supabase
    let userId = null
    let role = isAdmin ? 'admin' : 'client'

    try {
      const { data: usersData } = await db.auth.admin.listUsers()
      const existingUser = (usersData?.users || []).find((u) => u.email?.toLowerCase() === email)

      if (existingUser) {
        userId = existingUser.id
        const prof = await db.from('profiles').select('role').eq('id', userId).maybeSingle()
        if (prof?.data?.role) role = prof.data.role
      } else {
        const { data: newUser, error: createErr } = await db.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: { full_name: fullName, avatar_url: info.picture || '' },
        })

        if (!createErr && newUser?.user) {
          userId = newUser.user.id
        } else {
          userId = crypto.randomUUID()
        }
      }
    } catch (dbErr) {
      console.warn('Supabase user lookup/create warning:', dbErr.message)
      userId = userId || crypto.randomUUID()
    }

    // Ensure profile exists in profiles table
    try {
      await db.from('profiles').upsert({
        id: userId,
        full_name: fullName,
        email: email,
        role: role,
      })
    } catch (profErr) {
      console.warn('Profile upsert warning:', profErr.message)
    }

    // 4a) An admin with two-step verification must enter a code: no session is issued until then.
    if (role === 'admin' && (await mfa.isEnabled(userId))) {
      const ticket = signToken({ purpose: 'mfa', id: userId, email, full_name: fullName }, 300)
      return res.redirect(`${siteUrl(req)}/auth/callback?mfa=${encodeURIComponent(ticket)}&from=${encodeURIComponent('/admin')}`)
    }

    // 4) Sign session token
    const token = signToken({
      id: userId,
      email: email,
      full_name: fullName,
      role: role,
    })

    const nextPath = role === 'admin' ? (from.startsWith('/admin') ? from : '/admin') : (from.startsWith('/admin') ? '/dashboard' : from)
    return res.redirect(`${siteUrl(req)}/auth/callback?token=${encodeURIComponent(token)}&from=${encodeURIComponent(nextPath)}`)
  } catch (err) {
    console.error('Google callback error:', err)
    return fail(err.message || 'Authentication error. Please try again.')
  }
})

// Password reset: email a link, then set a new password with the token from that link.
r.post('/forgot', authLimiter, wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (email) await authClient().auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl(req)}/reset-password` }).catch(() => {})
  res.json({ ok: true }) // same answer whether or not the email exists
}))
r.post('/reset', authLimiter, wrap(async (req, res) => {
  const { access_token, password } = req.body || {}
  if (!access_token || String(password || '').length < 6) return bad(res, 'Use a password of at least 6 characters')
  const { data, error } = await db.auth.getUser(access_token)
  if (error || !data.user) return bad(res, 'This reset link has expired. Request a new one.', 401)
  const up = await db.auth.admin.updateUserById(data.user.id, { password })
  if (up.error) return bad(res, up.error.message)
  res.json({ ok: true })
}))

r.get('/session', requireAuth, (req, res) => res.json({ user: req.user, profile: req.profile }))
r.post('/logout', (_req, res) => res.json({ ok: true }))

export default r
