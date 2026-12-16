import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import * as P from '../src/lib/pushCore.js'

// The published example from RFC 8291 section 5: if this matches byte for byte, real browsers can read what we send.
const RFC = { asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN' }
test('encryption reproduces the RFC 8291 test vector exactly, and the RFC ciphertext decrypts', () => {
  const out = P.encryptPayload('When I grow up, I want to be a watermelon', { p256dh: RFC.uaPublic, auth: RFC.auth }, { salt: RFC.salt, asPrivate: RFC.asPrivate })
  assert.equal(out.toString('base64url'), RFC.body)
  assert.equal(P.decryptPayload(Buffer.from(RFC.body, 'base64url'), { uaPrivate: RFC.uaPrivate, uaPublic: RFC.uaPublic, auth: RFC.auth }).toString(), 'When I grow up, I want to be a watermelon')
})
function receiver() { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { e, uaPublic: e.getPublicKey().toString('base64url'), uaPrivate: e.getPrivateKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }
test('a random message round-trips (unicode, empty, near the size limit); each message uses a fresh salt and key', () => {
  const r = receiver()
  for (const msg of ['Hello ₦5,000 Ọlá 🎉', '', 'x'.repeat(P.MAX_PAYLOAD)]) { const enc = P.encryptPayload(msg, { p256dh: r.uaPublic, auth: r.auth }); assert.equal(P.decryptPayload(enc, r).toString(), msg); assert.ok(enc.length <= 4096 + 100) }
  const a = P.encryptPayload('same', { p256dh: r.uaPublic, auth: r.auth }), b = P.encryptPayload('same', { p256dh: r.uaPublic, auth: r.auth })
  assert.notDeepEqual(a, b)
})
test('encryption refuses oversized messages and malformed keys; a tampered message or wrong key cannot be read', () => {
  const r = receiver()
  assert.throws(() => P.encryptPayload('x'.repeat(P.MAX_PAYLOAD + 1), { p256dh: r.uaPublic, auth: r.auth }), /too large/)
  assert.throws(() => P.encryptPayload('hi', { p256dh: 'AAAA', auth: r.auth }), /Invalid/); assert.throws(() => P.encryptPayload('hi', { p256dh: r.uaPublic, auth: 'AAAA' }), /Invalid/)
  const enc = P.encryptPayload('secret', { p256dh: r.uaPublic, auth: r.auth }); enc[enc.length - 20] ^= 1
  assert.throws(() => P.decryptPayload(enc, r)); const other = receiver()
  assert.throws(() => P.decryptPayload(P.encryptPayload('secret', { p256dh: r.uaPublic, auth: r.auth }), { ...other }))
})
test('VAPID: keys are the right shape, and the signed note verifies with the public key (and with nothing else)', () => {
  const k = P.generateVapidKeys(); assert.equal(Buffer.from(k.publicKey, 'base64url').length, 65); assert.equal(Buffer.from(k.privateKey, 'base64url').length, 32)
  const now = Date.parse('2026-12-14T00:00:00Z'), h = P.vapidAuthorization({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', publicKey: k.publicKey, privateKey: k.privateKey, subject: 'mailto:hello@ellas.example', now })
  const m = h.match(/^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/); assert.ok(m); assert.equal(m[2], k.publicKey)
  const claims = P.verifyVapidJwt(m[1], k.publicKey); assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.equal(claims.sub, 'mailto:hello@ellas.example'); assert.equal(claims.exp, Math.floor(now / 1000) + 12 * 3600)
  assert.equal(P.verifyVapidJwt(m[1], P.generateVapidKeys().publicKey), null)
  const [a, b, c] = m[1].split('.'); const forged = `${a}.${Buffer.from(JSON.stringify({ ...claims, aud: 'https://evil.example' })).toString('base64url')}.${c}`
  assert.equal(P.verifyVapidJwt(forged, k.publicKey), null)
})
test('only genuine push services are allowed as destinations (the server must never be steered at other addresses)', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/xyz', 'https://web.push.apple.com/QOx', 'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.equal(P.isAllowedEndpoint(ok), true, ok)
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evilfcm.googleapis.com.attacker.io/', 'https://localhost/x', 'https://127.0.0.1/x', 'https://169.254.169.254/latest/meta-data', 'https://user:pw@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'ftp://fcm.googleapis.com/x', 'not a url', '', 'https://notfcm.googleapis.com.example.com', 'https://xfcm.googleapis.com.nope/']) assert.equal(P.isAllowedEndpoint(bad), false, bad)
  assert.equal(P.isAllowedEndpoint(`https://fcm.googleapis.com/${'a'.repeat(800)}`), false)
})
test('subscriptions from browsers are validated before they are stored', () => {
  const r = receiver(), good = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: r.uaPublic, auth: r.auth } }
  assert.equal(P.validateSubscription(good).ok, true)
  for (const bad of [null, {}, { ...good, endpoint: 'https://evil.example/x' }, { ...good, keys: { p256dh: 'x', auth: r.auth } }, { ...good, keys: { p256dh: r.uaPublic, auth: 'x' } }, { endpoint: good.endpoint }]) assert.equal(P.validateSubscription(bad).ok, false)
})
test('notification text is trimmed, markup-free in length, and links stay on our own site', () => {
  const p = JSON.parse(P.buildPayload({ title: '  Your quote\n is ready ', body: 'b'.repeat(500), url: '/dashboard/agreements/1' }))
  assert.equal(p.title, 'Your quote is ready'); assert.equal(p.body.length, 140); assert.equal(p.url, '/dashboard/agreements/1')
  for (const evil of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '']) assert.equal(JSON.parse(P.buildPayload({ title: 't', url: evil })).url, '/')
  assert.equal(JSON.parse(P.buildPayload({})).title, 'Ella’s Couture')
  assert.ok(Buffer.byteLength(P.buildPayload({ title: 't'.repeat(999), body: 'b'.repeat(999), url: `/${'u'.repeat(999)}` })) < P.MAX_PAYLOAD)
})
test('a gone or unknown subscription is dropped; temporary errors are not', () => { assert.equal(P.shouldDrop(410), true); assert.equal(P.shouldDrop(404), true); for (const s of [200, 201, 400, 401, 413, 429, 500, 503]) assert.equal(P.shouldDrop(s), false, String(s)) })
