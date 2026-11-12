import { db } from '../lib/db.js'
import { verifyToken } from '../lib/token.js'

export async function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return res.status(401).json({ error: 'Please sign in' })

  // 1. Check if it's a server-signed JWT token (for default admin or API users)
  const payload = verifyToken(token)
  if (payload) {
    req.user = {
      id: payload.id || '00000000-0000-0000-0000-000000000001',
      email: payload.email,
      user_metadata: { full_name: payload.full_name }
    }
    req.profile = {
      id: req.user.id,
      full_name: payload.full_name || 'Studio Admin',
      role: payload.role || 'admin',
      email: payload.email
    }
    return next()
  }

  // 2. Otherwise verify with Supabase
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return res.status(401).json({ error: 'Session expired, please sign in again' })

  let { data: profile } = await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
  const isEnvAdmin = process.env.ADMIN_EMAIL && data.user.email?.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()

  if (!profile) {
    const meta = data.user.user_metadata || {}
    const ins = await db.from('profiles').upsert({
      id: data.user.id,
      full_name: meta.full_name || meta.name || null,
      role: isEnvAdmin ? 'admin' : 'client'
    }).select().single()
    profile = ins.data
  }

  if (isEnvAdmin && profile) {
    profile.role = 'admin'
  }

  req.user = data.user
  req.profile = profile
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
