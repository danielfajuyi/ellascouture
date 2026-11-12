import { Router } from 'express'
import crypto from 'crypto'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const strict = rateLimit({ windowMs: 15 * 60_000, limit: 15 })

function codeOk(code) {
  const expected = process.env.ADMIN_INVITE_CODE
  if (!expected || !code) return false
  const a = Buffer.from(String(code)), b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Admin sign-in (supports default admin credentials from .env)
r.post('/login', strict, wrap(async (req, res) => {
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

  // 2. Otherwise authenticate via Supabase and ensure admin role
  const { data, error } = await db.auth.signInWithPassword({ email: normEmail, password })
  if (error || !data.session) return bad(res, error?.message || 'Invalid email or password', 401)

  let { data: profile } = await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
  const isEnvAdmin = adminEmail && normEmail === adminEmail

  if (profile?.role !== 'admin' && !isEnvAdmin) {
    return bad(res, 'Access denied. This account does not have admin privileges.', 403)
  }

  if (isEnvAdmin && (!profile || profile.role !== 'admin')) {
    const meta = data.user.user_metadata || {}
    const ins = await db.from('profiles').upsert({ id: data.user.id, full_name: meta.full_name || 'Studio Admin', role: 'admin' }).select().single()
    profile = ins.data
  }

  res.json({
    ok: true,
    token: data.session.access_token,
    user: data.user,
    profile
  })
}))

// New admin account: needs the invite code. No email confirmation step (the code is the proof).
r.post('/register', strict, wrap(async (req, res) => {
  if (!process.env.ADMIN_INVITE_CODE) return bad(res, 'Admin sign-up is not enabled on this server', 503)
  const { full_name, email, password, code } = req.body || {}
  if (!codeOk(code)) return bad(res, 'Invalid invite code', 403)
  if (!full_name?.trim() || !email?.trim() || String(password || '').length < 8) return bad(res, 'Enter your name, email and a password of at least 8 characters')
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })
  if (error) return bad(res, /already/i.test(error.message) ? 'An account with this email already exists. Sign in, then claim admin access with the code.' : error.message)
  must(await db.from('profiles').upsert({ id: data.user.id, full_name, role: 'admin' }))
  
  const token = signToken({ id: data.user.id, email, full_name, role: 'admin' })
  res.status(201).json({ ok: true, token, user: data.user, profile: { id: data.user.id, full_name, role: 'admin' } })
}))

// Existing account claims admin access with the code.
r.post('/claim', strict, requireAuth, wrap(async (req, res) => {
  if (!codeOk(req.body?.code)) return bad(res, 'Invalid invite code', 403)
  must(await db.from('profiles').update({ role: 'admin' }).eq('id', req.user.id))
  res.json({ ok: true })
}))

export default r
