import crypto from 'node:crypto'

// ---- Base32 (RFC 4648), what authenticator apps expect ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function base32Encode(buf) {
  let bits = 0, value = 0, out = ''
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5 }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31]
  return out
}
export function base32Decode(str) {
  let bits = 0, value = 0; const out = []
  for (const ch of String(str).toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | B32.indexOf(ch); bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8 }
  }
  return Buffer.from(out)
}

// ---- TOTP (RFC 6238): 6 digits, 30 second steps, HMAC-SHA1 ----
export const STEP = 30
export const generateSecret = () => base32Encode(crypto.randomBytes(20))
export function hotp(secretBuf, counter, digits = 6) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter))
  const h = crypto.createHmac('sha1', secretBuf).update(msg).digest()
  const o = h[h.length - 1] & 15
  const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(bin % 10 ** digits).padStart(digits, '0')
}
export const stepOf = (ms = Date.now()) => Math.floor(ms / 1000 / STEP)
export const totpNow = (secretB32, ms = Date.now(), digits = 6) => hotp(base32Decode(secretB32), stepOf(ms), digits)

// Accepts the current code and one step either side (clock drift). Returns the matched step, or null.
// `lastStep` blocks re-using a code that was already accepted.
export function verifyTotp(secretB32, code, { ms = Date.now(), lastStep = 0, window = 1 } = {}) {
  const c = String(code || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(c)) return null
  const key = base32Decode(secretB32), now = stepOf(ms)
  let hit = null
  for (let s = now - window; s <= now + window; s++) {
    const a = Buffer.from(hotp(key, s)), b = Buffer.from(c)
    if (crypto.timingSafeEqual(a, b) && s > Number(lastStep || 0)) hit = s
  }
  return hit
}
export const otpauthUri = ({ secret, account, issuer = 'Ella’s Couture' }) =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`

// ---- Encrypt the secret at rest (AES-256-GCM) ----
const keyOf = (k) => crypto.createHash('sha256').update(String(k)).digest()
export function encrypt(plain, k) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(k), iv)
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()])
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.')
}
export function decrypt(blob, k) {
  const [iv, tag, ct] = String(blob).split('.').map((s) => Buffer.from(s, 'base64url'))
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(k), iv); d.setAuthTag(tag)
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8')
}

// ---- Backup codes: shown once, stored only as hashes ----
const sha = (v) => crypto.createHash('sha256').update(String(v).toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex')
export function newBackupCodes(n = 8) {
  const codes = Array.from({ length: n }, () => { const h = crypto.randomBytes(5).toString('hex'); return `${h.slice(0, 5)}-${h.slice(5)}` })
  return { codes, hashes: codes.map(sha) }
}
export const hashBackup = sha
export const looksLikeBackup = (c) => /^[a-f0-9]{5}-?[a-f0-9]{5}$/i.test(String(c || '').trim())
