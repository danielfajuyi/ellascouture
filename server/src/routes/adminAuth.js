import { Router } from 'express'
import crypto from 'crypto'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { loginWithPassword } from '../lib/login.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const strict = rateLimit({ windowMs: 15 * 60_000, limit: 15 })

function codeOk(code) {
  const expected = process.env.ADMIN_INVITE_CODE
  if (!expected || !code) return false
  const a = Buffer.from(String(code)), b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Admin sign-in: only accounts with the admin role (or the .env default admin) get in.
r.post('/login', strict, wrap(async (req, res) => {
  res.json(await loginWithPassword(req.body?.email, req.body?.password, { adminOnly: true }))
}))

// New admin account: needs the invite code.
r.post('/register', strict, wrap(async (req, res) => {
  if (!process.env.ADMIN_INVITE_CODE) return bad(res, 'Admin sign-up is not enabled on this server', 503)
  const { full_name, email, password, code } = req.body || {}
  if (!codeOk(code)) return bad(res, 'Invalid invite code', 403)
  if (!full_name?.trim() || !email?.trim() || String(password || '').length < 8) return bad(res, 'Enter your name, email and a password of at least 8 characters')
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })
  if (error) return bad(res, /already|registered|exists/i.test(error.message) ? 'An account with this email already exists. Sign in, then claim admin access with the code.' : error.message)
  must(await db.from('profiles').upsert({ id: data.user.id, full_name, role: 'admin' }))
  try { return res.status(201).json(await loginWithPassword(email, password, { adminOnly: true })) }
  catch { return res.status(201).json({ ok: true, token: signToken({ id: data.user.id, email, full_name, role: 'admin' }), user: data.user, profile: { id: data.user.id, full_name, role: 'admin' } }) }
}))

// Existing account (for example signed in with Google) claims admin access with the code.
r.post('/claim', strict, requireAuth, wrap(async (req, res) => {
  if (!codeOk(req.body?.code)) return bad(res, 'Invalid invite code', 403)
  must(await db.from('profiles').update({ role: 'admin' }).eq('id', req.user.id))
  res.json({ ok: true })
}))

export default r
