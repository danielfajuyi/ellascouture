import crypto from 'node:crypto'

// Secret for server-signed tokens (the .env admin login). Set JWT_SECRET to a long random string.
// If it is missing we derive one from the service key, but we never fall back to a public default.
function secret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!k) throw new Error('Set JWT_SECRET in the server environment')
  return crypto.createHmac('sha256', k).update('ellas-api-token-v1').digest('hex')
}

export function signToken(payload, expiresInSeconds = 7 * 24 * 3600) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url')
  const signature = crypto.createHmac('sha256', secret()).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${signature}`
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const [header, body, signature] = parts
    const expected = crypto.createHmac('sha256', secret()).update(`${header}.${body}`).digest()
    const given = Buffer.from(signature, 'base64url')
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null
    return payload
  } catch {
    return null
  }
}

export const signAdminToken = (payload) => signToken({ ...payload, role: 'admin' })
export const verifyAdminToken = verifyToken
