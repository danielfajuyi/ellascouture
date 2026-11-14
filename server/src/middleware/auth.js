import { db } from '../lib/db.js'
import { verifyToken } from '../lib/token.js'
import { ensureProfile } from '../lib/login.js'

export async function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return res.status(401).json({ error: 'Please sign in' })

  // 1) Server-signed token (the default admin from .env)
  const payload = verifyToken(token)
  if (payload) {
    req.user = { id: payload.id, email: payload.email, user_metadata: { full_name: payload.full_name } }
    req.profile = { id: payload.id, full_name: payload.full_name || 'Studio Admin', role: payload.role || 'admin', email: payload.email }
    return next()
  }

  // 2) Supabase session token (normal accounts, Google sign-in)
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return res.status(401).json({ error: 'Session expired, please sign in again' })
  req.user = data.user
  req.profile = await ensureProfile(data.user) // self-heals a missing profile row
  next()
}

export function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next()
  return requireAuth(req, res, next)
}

export const requireAdmin = [
  requireAuth,
  (req, res, next) => (req.profile?.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' })),
]
