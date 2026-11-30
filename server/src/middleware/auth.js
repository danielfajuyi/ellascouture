import { db } from '../lib/db.js'
import { verifyToken } from '../lib/token.js'
import { ensureProfile } from '../lib/login.js'
import { ENV_ADMIN_ID, permsOf, staffRoleOf } from '../lib/permissions.js'
import { mfa } from '../lib/security.js'
import { getSetting } from '../lib/settings.js'

const mfaRequired = (res) => res.status(401).json({ error: 'Two-step verification is required. Please sign in again.', code: 'mfa_required' })

// Everything downstream reads req.user, req.profile (with .staff and .perms) and req.staff.
function attach(req, user, profile) {
  req.user = user
  req.staff = staffRoleOf(profile)
  req.profile = { ...profile, staff: req.staff, perms: permsOf(req.staff) }
}

export async function requireAuth(req, res, next) {
  if (req.profile && req.user) return next() // already checked earlier in this request
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return res.status(401).json({ error: 'Please sign in' })
  try {
    // 1) Server-signed token (the .env admin, Google sign-in, or a finished two-step sign-in)
    const payload = verifyToken(token)
    if (payload) {
      if (payload.purpose) return res.status(401).json({ error: 'Please sign in' }) // a half-finished 2FA ticket is not a session
      let profile
      if (payload.id === ENV_ADMIN_ID) profile = { id: ENV_ADMIN_ID, full_name: payload.full_name || 'Studio Admin', role: 'admin', email: payload.email }
      else {
        // The role is ALWAYS read from the database, never trusted from the token, so removing someone's access works immediately.
        const { data } = await db.from('profiles').select('*').eq('id', payload.id).maybeSingle()
        profile = data || { id: payload.id, full_name: payload.full_name, role: payload.role || 'client', email: payload.email }
      }
      if (profile.role === 'admin' && payload.mfa !== true && (await mfa.isEnabled(profile.id))) return mfaRequired(res)
      attach(req, { id: payload.id, email: payload.email, user_metadata: { full_name: payload.full_name } }, { ...profile, email: profile.email || payload.email })
      req.mfaDone = payload.mfa === true
      return next()
    }

    // 2) Supabase session token (normal accounts)
    const { data, error } = await db.auth.getUser(token)
    if (error || !data.user) return res.status(401).json({ error: 'Session expired, please sign in again' })
    const profile = await ensureProfile(data.user) // self-heals a missing profile row
    // An admin with two-step verification on may NOT use a raw Supabase session: otherwise the password alone would get in.
    if (profile?.role === 'admin' && (await mfa.isEnabled(data.user.id))) return mfaRequired(res)
    attach(req, data.user, profile)
    next()
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Server error', code: e.code })
  }
}

export function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next()
  return requireAuth(req, res, next)
}

export const requireAdmin = [
  requireAuth,
  async (req, res, next) => {
    if (req.profile?.role !== 'admin') return res.status(403).json({ error: 'Admins only' })
    try {
      // Optional house rule: everyone on the team must use two-step verification.
      const sec = await getSetting('security')
      if (sec.require_2fa && !(await mfa.isEnabled(req.profile.id)) && !/^\/security(\/|$)/.test(req.path)) {
        return res.status(403).json({ error: 'Set up two-step verification to continue.', code: 'mfa_setup_required' })
      }
    } catch (e) { return res.status(e.status || 500).json({ error: e.message }) }
    next()
  },
]
