import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30 })

r.post('/login', authLimiter, wrap(async (req, res) => {
  const { email, password } = req.body || {}
  if (!email?.trim() || !password) return bad(res, 'Email and password are required')

  const normEmail = email.trim().toLowerCase()
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD

  // 1. Check default admin credentials from .env
  if (adminEmail && adminPassword && normEmail === adminEmail && password === adminPassword) {
    const user = {
      id: '00000000-0000-0000-0000-000000000001',
      email: process.env.ADMIN_EMAIL,
      user_metadata: { full_name: 'Studio Admin' }
    }
    const profile = {
      id: user.id,
      full_name: 'Studio Admin',
      role: 'admin',
      email: user.email
    }
    const token = signToken({ id: user.id, email: user.email, full_name: profile.full_name, role: 'admin' })
    return res.json({ ok: true, token, user, profile })
  }

  // 2. Otherwise authenticate via Supabase
  const { data, error } = await db.auth.signInWithPassword({ email: normEmail, password })
  if (error || !data.session) {
    return bad(res, error?.message || 'Invalid email or password', 401)
  }

  // Fetch profile
  let { data: profile } = await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
  if (!profile) {
    const meta = data.user.user_metadata || {}
    const isEnvAdmin = adminEmail && normEmail === adminEmail
    const ins = await db.from('profiles').upsert({
      id: data.user.id,
      full_name: meta.full_name || meta.name || null,
      role: isEnvAdmin ? 'admin' : 'client'
    }).select().single()
    profile = ins.data
  }

  res.json({
    ok: true,
    token: data.session.access_token,
    user: data.user,
    profile
  })
}))

r.post('/register', authLimiter, wrap(async (req, res) => {
  const { full_name, email, password } = req.body || {}
  if (!email?.trim() || !password) return bad(res, 'Email and password are required')
  if (String(password).length < 6) return bad(res, 'Password must be at least 6 characters')

  const normEmail = email.trim().toLowerCase()

  // Attempt creation via Supabase Admin API
  const { data, error } = await db.auth.admin.createUser({
    email: normEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: full_name?.trim() }
  })

  if (error) {
    // If user already exists
    if (/already/i.test(error.message)) {
      return bad(res, 'An account with this email already exists. Try signing in.', 409)
    }
    // If DB trigger failed
    return bad(res, error.message || 'Registration failed', 400)
  }

  // Ensure profile is inserted
  await db.from('profiles').upsert({
    id: data.user.id,
    full_name: full_name?.trim() || null,
    role: 'client'
  })

  // Sign in to create token
  const signRes = await db.auth.signInWithPassword({ email: normEmail, password })
  const token = signRes.data?.session?.access_token || signToken({ id: data.user.id, email: normEmail, full_name, role: 'client' })

  res.status(201).json({
    ok: true,
    token,
    user: data.user,
    profile: { id: data.user.id, full_name, role: 'client' }
  })
}))

r.get('/session', requireAuth, (req, res) => {
  res.json({ user: req.user, profile: req.profile })
})

r.post('/logout', (_req, res) => {
  res.json({ ok: true })
})

export default r

