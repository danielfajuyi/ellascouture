import { Router } from 'express'
import crypto from 'crypto'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { signToken } from '../lib/token.js'
import { decorate, finishMfaLogin, loginWithPassword } from '../lib/login.js'
import { STAFF_ROLES } from '../lib/permissions.js'
import { writeAudit } from '../lib/audit.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const strict = rateLimit({ windowMs: 15 * 60_000, limit: 15 })
const mfaLimit = rateLimit({ windowMs: 15 * 60_000, limit: 12 })

function codeOk(code) {
  const expected = process.env.ADMIN_INVITE_CODE
  if (!expected || !code) return false
  const a = Buffer.from(String(code)), b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Role given to someone who joins with the invite code. Least privilege by default: the invite code is
// shared with staff, so it must not hand out owner powers. The first-ever admin on a fresh install is the owner.
async function inviteRole() {
  const want = process.env.ADMIN_INVITE_ROLE
  if (STAFF_ROLES.includes(want)) return want
  const envOwner = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD)
  if (envOwner) return 'frontdesk'
  const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin').or('staff_role.is.null,staff_role.eq.owner')
  return (count || 0) > 0 ? 'frontdesk' : 'owner'
}

const who = (email) => ({ name: String(email || '').slice(0, 80) })

// Admin sign-in: only accounts with the admin role (or the .env default admin) get in.
// If the account uses two-step verification the answer is { mfa_required, mfa_token } and NO session.
r.post('/login', strict, wrap(async (req, res) => {
  try {
    const out = await loginWithPassword(req.body?.email, req.body?.password, { adminOnly: true })
    await writeAudit({ actor: { id: out.profile?.id, full_name: out.profile?.full_name, staff: out.profile?.staff }, action: out.mfa_required ? 'auth.password_ok' : 'auth.login', summary: out.mfa_required ? 'Password accepted, waiting for two-step code' : 'Signed in to the studio', ip: req.ip })
    res.json(out)
  } catch (e) {
    await writeAudit({ actor: who(req.body?.email), action: 'auth.login_failed', summary: `Failed studio sign-in for ${String(req.body?.email || '').slice(0, 80)}`, ip: req.ip, ok: false })
    throw e
  }
}))

// Step 2 of sign-in: the ticket from step 1 plus the 6-digit code (or a backup code).
r.post('/mfa', mfaLimit, wrap(async (req, res) => {
  try {
    const out = await finishMfaLogin(req.body?.mfa_token, req.body?.code)
    await writeAudit({ actor: { id: out.profile.id, full_name: out.profile.full_name, staff: out.profile.staff }, action: 'auth.login', summary: `Signed in with two-step verification (${out.method === 'backup' ? 'backup code' : 'app code'})`, ip: req.ip })
    res.json(out)
  } catch (e) {
    await writeAudit({ actor: {}, action: 'auth.mfa_failed', summary: e.message, ip: req.ip, ok: false })
    throw e
  }
}))

// New admin account: needs the invite code.
r.post('/register', strict, wrap(async (req, res) => {
  if (!process.env.ADMIN_INVITE_CODE) return bad(res, 'Admin sign-up is not enabled on this server', 503)
  const { full_name, email, password, code } = req.body || {}
  if (!codeOk(code)) return bad(res, 'Invalid invite code', 403)
  if (!full_name?.trim() || !email?.trim() || String(password || '').length < 8) return bad(res, 'Enter your name, email and a password of at least 8 characters')
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })
  if (error) return bad(res, /already|registered|exists/i.test(error.message) ? 'An account with this email already exists. Sign in, then claim admin access with the code.' : error.message)
  const staff_role = await inviteRole()
  must(await db.from('profiles').upsert({ id: data.user.id, full_name, role: 'admin', staff_role, email }))
  await writeAudit({ actor: { id: data.user.id, full_name, staff: staff_role }, action: 'staff.joined', entity: 'staff', entityId: data.user.id, summary: `${full_name} joined the studio team as ${staff_role} with the invite code`, ip: req.ip })
  try { return res.status(201).json(await loginWithPassword(email, password, { adminOnly: true })) }
  catch { return res.status(201).json({ ok: true, token: signToken({ id: data.user.id, email, full_name, role: 'admin' }), user: data.user, profile: decorate({ id: data.user.id, full_name, role: 'admin', staff_role }) }) }
}))

// Existing account (for example signed in with Google) claims admin access with the code.
r.post('/claim', strict, requireAuth, wrap(async (req, res) => {
  if (!codeOk(req.body?.code)) return bad(res, 'Invalid invite code', 403)
  const staff_role = await inviteRole()
  must(await db.from('profiles').update({ role: 'admin', staff_role }).eq('id', req.user.id))
  await writeAudit({ actor: { id: req.user.id, full_name: req.profile?.full_name, staff: staff_role }, action: 'staff.joined', entity: 'staff', entityId: req.user.id, summary: `${req.profile?.full_name || 'A customer'} claimed studio access as ${staff_role}`, ip: req.ip })
  res.json({ ok: true })
}))

export default r
