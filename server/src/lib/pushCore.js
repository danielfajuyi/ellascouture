// Web Push without dependencies: VAPID (RFC 8292) + message encryption (RFC 8291, aes128gcm) on node:crypto. PURE.
import crypto from 'node:crypto'

const b64u = (b) => Buffer.from(b).toString('base64url')
const fromB64u = (s) => Buffer.from(String(s), 'base64url')

export function generateVapidKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = privateKey.export({ format: 'jwk' })
  const pub = Buffer.concat([Buffer.from([4]), fromB64u(jwk.x), fromB64u(jwk.y)])
  return { publicKey: b64u(pub), privateKey: jwk.d }
}
const privateKeyObject = (publicKey, privateKey) => { const pub = fromB64u(publicKey); return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' }) }

// The browsers' push services only accept a message if it carries a signed note saying who sent it.
export function vapidAuthorization({ endpoint, publicKey, privateKey, subject, now = Date.now(), ttlSec = 12 * 3600 }) {
  const aud = new URL(endpoint).origin
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), claims = b64u(JSON.stringify({ aud, exp: Math.floor(now / 1000) + ttlSec, sub: subject }))
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${claims}`), { key: privateKeyObject(publicKey, privateKey), dsaEncoding: 'ieee-p1363' })
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`
}
export function verifyVapidJwt(jwt, publicKey) {
  const [h, c, s] = jwt.split('.'), pub = fromB64u(publicKey)
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' })
  return crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64u(s)) ? JSON.parse(fromB64u(c).toString()) : null
}

const RS = 4096
export const MAX_PAYLOAD = 3500
const hkdf = (ikm, salt, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len))
function keys(ecdh, uaPublic, asPublic, auth, salt) {
  const ikm = hkdf(ecdh, auth, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32)
  return { cek: hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce: hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12) }
}
// opts.salt / opts.asPrivate exist only so the RFC's published test vector can be checked; in real use they are random.
export function encryptPayload(payload, { p256dh, auth }, opts = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8')
  if (data.length > MAX_PAYLOAD) throw new Error('Notification is too large')
  const ua = fromB64u(p256dh), authSecret = fromB64u(auth)
  if (ua.length !== 65 || ua[0] !== 4 || authSecret.length !== 16) throw new Error('Invalid subscription keys')
  const ecdh = crypto.createECDH('prime256v1')
  if (opts.asPrivate) ecdh.setPrivateKey(fromB64u(opts.asPrivate)); else ecdh.generateKeys()
  const asPublic = ecdh.getPublicKey(), salt = opts.salt ? fromB64u(opts.salt) : crypto.randomBytes(16)
  const { cek, nonce } = keys(ecdh.computeSecret(ua), ua, asPublic, authSecret, salt)
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const ct = Buffer.concat([c.update(Buffer.concat([data, Buffer.from([2])])), c.final(), c.getAuthTag()]) // 0x02 marks the last (only) record
  const header = Buffer.alloc(21); salt.copy(header, 0); header.writeUInt32BE(RS, 16); header[20] = asPublic.length
  return Buffer.concat([header, asPublic, ct])
}
export function decryptPayload(body, { uaPrivate, uaPublic, auth }) {
  const salt = body.subarray(0, 16), idlen = body[20], asPublic = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen)
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(fromB64u(uaPrivate))
  const ua = fromB64u(uaPublic), { cek, nonce } = keys(ecdh.computeSecret(asPublic), ua, asPublic, fromB64u(auth), salt)
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16))
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()])
  let end = plain.length - 1; while (end >= 0 && plain[end] === 0) end--
  if (plain[end] !== 2) throw new Error('Bad padding')
  return plain.subarray(0, end)
}

// The server posts to whatever address a browser hands it, so only the real push services are allowed (otherwise this is a way to make the server call anything).
const HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']
export function isAllowedEndpoint(endpoint) {
  let u
  try { u = new URL(endpoint) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || String(endpoint).length > 700) return false
  const h = u.hostname.toLowerCase()
  return HOSTS.some((d) => h === d || h.endsWith(`.${d}`))
}
export function validateSubscription(b) {
  const endpoint = String(b?.endpoint || ''), p256dh = String(b?.keys?.p256dh || ''), auth = String(b?.keys?.auth || '')
  if (!isAllowedEndpoint(endpoint)) return { ok: false, error: 'That notification service is not supported.' }
  try { const k = fromB64u(p256dh), a = fromB64u(auth); if (k.length !== 65 || k[0] !== 4 || a.length !== 16) throw 0 } catch { return { ok: false, error: 'Invalid subscription.' } }
  return { ok: true, sub: { endpoint, p256dh, auth } }
}
// Only same-site paths, a short body, and no markup: the phone shows exactly this text.
export function buildPayload({ title, body = '', url = '/', tag } = {}) {
  const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)
  return JSON.stringify({ title: clean(title, 80) || 'Ella’s Couture', body: clean(body, 140), url: /^\/(?!\/)/.test(String(url)) ? String(url).slice(0, 300) : '/', tag: tag ? clean(tag, 40) : undefined })
}
export const shouldDrop = (status) => status === 404 || status === 410
