import crypto from 'node:crypto'
import { db } from './db.js'
import { authClient } from './authClient.js'
import { signToken, verifyToken } from './token.js'
import { mfa } from './security.js'
import { permsOf, staffRoleOf } from './permissions.js'

export { ENV_ADMIN_ID } from './permissions.js'
import { ENV_ADMIN_ID } from './permissions.js'
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })
// Profile as the website needs it: with the staff role and the list of things it may do.
export const decorate = (p) => { const staff = staffRoleOf(p); return { ...p, staff, perms: permsOf(staff) } }
const mfaChallenge = (id, email, full_name) => ({ ok: true, mfa_required: true, mfa_token: signToken({ purpose: 'mfa', id, email, full_name }, 300) })
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest()
const sameSecret = (a, b) => crypto.timingSafeEqual(sha(a), sha(b))

// The .env admin email can never be registered as a normal account.
export const isReservedEmail = (email) => {
  const a = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  return Boolean(a) && String(email || '').trim().toLowerCase() === a
}

export async function ensureProfile(user) {
  let { data: profile } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle()
  if (!profile) {
    const meta = user.user_metadata || {}
    const ins = await db.from('profiles').upsert({ id: user.id, full_name: meta.full_name || meta.name || null, role: 'client' }).select().single()
    profile = ins.data
  }
  return profile
}

const friendly = (m = '') =>
  /invalid login/i.test(m) ? 'Incorrect email or password.' : /not confirmed/i.test(m) ? 'Please confirm your email first, then sign in.' : m || 'Could not sign in.'

// Email + password sign-in. Handles the default admin from .env, then normal Supabase accounts.
export async function loginWithPassword(email, password, { adminOnly = false } = {}) {
  const e = String(email || '').trim().toLowerCase()
  if (!e || !password) throw fail(400, 'Email and password are required')

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD
  if (adminEmail && adminPassword && e === adminEmail && sameSecret(password, adminPassword)) {
    const user = { id: ENV_ADMIN_ID, email: process.env.ADMIN_EMAIL, user_metadata: { full_name: 'Studio Admin' } }
    const profile = { id: ENV_ADMIN_ID, full_name: 'Studio Admin', role: 'admin', email: user.email }
    if (await mfa.isEnabled(ENV_ADMIN_ID)) return mfaChallenge(ENV_ADMIN_ID, user.email, 'Studio Admin')
    return { ok: true, token: signToken({ id: ENV_ADMIN_ID, email: user.email, full_name: 'Studio Admin', role: 'admin' }), user, profile: decorate(profile) }
  }

  const { data, error } = await authClient().auth.signInWithPassword({ email: e, password })
  if (error || !data.session) throw fail(401, friendly(error?.message))
  const profile = await ensureProfile(data.user)
  if (adminOnly && profile?.role !== 'admin') throw fail(403, 'Access denied. This account does not have admin privileges.')
  // Admins with two-step verification get NO session until the code is checked (this holds on every sign-in page).
  if (profile?.role === 'admin' && (await mfa.isEnabled(profile.id))) return mfaChallenge(profile.id, data.user.email, profile.full_name)
  if (profile?.role === 'admin') db.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', profile.id).then(() => {}, () => {})
  return { ok: true, token: data.session.access_token, refresh_token: data.session.refresh_token, user: data.user, profile: decorate({ ...profile, email: data.user.email }) }
}

// Second step of an admin sign-in: the ticket from the first step + a code from the app (or a backup code).
export async function finishMfaLogin(ticket, code) {
  const p = verifyToken(ticket)
  if (!p || p.purpose !== 'mfa') throw fail(401, 'This sign-in expired. Please start again.', 'mfa_expired')
  const result = await mfa.verify(p.id, code)
  let profile
  if (p.id === ENV_ADMIN_ID) profile = { id: ENV_ADMIN_ID, full_name: p.full_name || 'Studio Admin', role: 'admin', email: p.email }
  else {
    const { data } = await db.from('profiles').select('*').eq('id', p.id).maybeSingle()
    profile = data
  }
  if (!profile || profile.role !== 'admin') throw fail(403, 'This account no longer has studio access.')
  db.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', profile.id).then(() => {}, () => {})
  const hours = Number(process.env.MFA_SESSION_HOURS || 72)
  const token = signToken({ id: profile.id, email: p.email, full_name: profile.full_name, role: 'admin', mfa: true }, hours * 3600)
  return { ok: true, token, user: { id: profile.id, email: p.email }, profile: decorate({ ...profile, email: p.email }), method: result.method, backup_left: result.backupLeft }
}
