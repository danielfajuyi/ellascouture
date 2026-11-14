import crypto from 'node:crypto'
import { db } from './db.js'
import { authClient } from './authClient.js'
import { signToken } from './token.js'

export const ENV_ADMIN_ID = '00000000-0000-0000-0000-000000000001'
const fail = (status, message) => Object.assign(new Error(message), { status })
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
    return { ok: true, token: signToken({ id: ENV_ADMIN_ID, email: user.email, full_name: 'Studio Admin', role: 'admin' }), user, profile }
  }

  const { data, error } = await authClient().auth.signInWithPassword({ email: e, password })
  if (error || !data.session) throw fail(401, friendly(error?.message))
  const profile = await ensureProfile(data.user)
  if (adminOnly && profile?.role !== 'admin') throw fail(403, 'Access denied. This account does not have admin privileges.')
  return { ok: true, token: data.session.access_token, refresh_token: data.session.refresh_token, user: data.user, profile }
}
