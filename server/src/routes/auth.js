import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { authClient } from '../lib/authClient.js'
import { wrap, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { siteUrl } from '../lib/site.js'
import { loginWithPassword, isReservedEmail } from '../lib/login.js'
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
  await db.from('profiles').upsert({ id: data.user.id, full_name: full_name?.trim() || null, role: 'client' })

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

// Google sign-in: send the browser to Supabase, which talks to Google and returns to /auth/callback.
r.get('/google', (req, res) => {
  const base = process.env.SUPABASE_URL
  if (!base) return res.status(503).send('Server is missing SUPABASE_URL')
  const redirectTo = `${siteUrl(req)}/auth/callback`
  res.redirect(`${base}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`)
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
