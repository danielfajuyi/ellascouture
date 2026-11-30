import test from 'node:test'
import assert from 'node:assert/strict'
import { base32Decode, base32Encode, decrypt, encrypt, hotp, totpNow, verifyTotp, otpauthUri } from '../src/lib/totp.js'
import { makeMfa } from '../src/lib/mfa.js'

// ---- RFC 6238 Appendix B test vector (SHA-1, secret "12345678901234567890") ----
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'))
test('TOTP matches the RFC 6238 test vectors', () => {
  const key = Buffer.from('12345678901234567890')
  assert.equal(hotp(key, 1, 8), '94287082')            // T = 59
  assert.equal(hotp(key, 37037036, 8), '07081804')     // T = 1111111109
  assert.equal(hotp(key, 37037037, 8), '14050471')     // T = 1111111111
  assert.equal(hotp(key, 41152263, 8), '89005924')     // T = 1234567890
  assert.equal(totpNow(RFC_SECRET, 59_000, 8), '94287082')
})
test('base32 round-trips', () => {
  for (const n of [1, 5, 10, 20, 33]) { const b = Buffer.from(Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256)); assert.deepEqual(base32Decode(base32Encode(b)), b) }
})
test('codes: one step of drift is fine, two is not; wrong shape rejected', () => {
  const t0 = 1_700_000_000_000, code = totpNow(RFC_SECRET, t0)
  assert.notEqual(verifyTotp(RFC_SECRET, code, { ms: t0 }), null)
  assert.notEqual(verifyTotp(RFC_SECRET, code, { ms: t0 + 30_000 }), null)
  assert.equal(verifyTotp(RFC_SECRET, code, { ms: t0 + 90_000 }), null)
  assert.equal(verifyTotp(RFC_SECRET, '12345', { ms: t0 }), null)
  assert.equal(verifyTotp(RFC_SECRET, 'abcdef', { ms: t0 }), null)
})
test('a code cannot be used twice (replay)', () => {
  const t0 = 1_700_000_000_000, code = totpNow(RFC_SECRET, t0), step = verifyTotp(RFC_SECRET, code, { ms: t0 })
  assert.equal(verifyTotp(RFC_SECRET, code, { ms: t0, lastStep: step }), null)
})
test('secret encryption: round-trip, wrong key fails, tamper fails', () => {
  const blob = encrypt('JBSWY3DPEHPK3PXP', 'k1')
  assert.equal(decrypt(blob, 'k1'), 'JBSWY3DPEHPK3PXP')
  assert.throws(() => decrypt(blob, 'k2'))
  const parts = blob.split('.'); parts[2] = Buffer.from('x' + Buffer.from(parts[2], 'base64url').toString('latin1').slice(1), 'latin1').toString('base64url')
  assert.throws(() => decrypt(parts.join('.'), 'k1'))
})
test('otpauth URI is what authenticator apps expect', () => {
  const u = otpauthUri({ secret: 'ABC234', account: 'ella@x.com' })
  assert.match(u, /^otpauth:\/\/totp\/Ella%E2%80%99s%20Couture%3Aella%40x\.com\?secret=ABC234&issuer=/)
})

// ---- A tiny in-memory stand-in for the one table the MFA code uses ----
function fakeDb() {
  const rows = new Map()
  const from = () => {
    let filter = null, op = 'select', patch = null
    const api = {
      select: () => api, eq: (_c, v) => { filter = v; return api },
      maybeSingle: async () => ({ data: rows.get(filter) || null, error: null }),
      upsert: async (r) => { rows.set(r.user_id, { ...r }); return { error: null } },
      update: (p) => { op = 'update'; patch = p; return api },
      delete: () => { op = 'delete'; return api },
      then: (res) => { if (op === 'update' && rows.has(filter)) rows.set(filter, { ...rows.get(filter), ...patch }); if (op === 'delete') rows.delete(filter); return Promise.resolve({ error: null }).then(res) },
    }
    return api
  }
  return { from, rows }
}
const setup = () => { const d = fakeDb(); let t = 1_700_000_000_000; const clock = { now: () => t, adv: (ms) => { t += ms } }; return { d, clock, mfa: makeMfa({ db: d, key: 'test-key', now: clock.now }) } }
const enrol = async ({ mfa, d, clock }, id = 'u1') => { const { secret } = await mfa.start(id, 'a@b.c'); const { backupCodes } = await mfa.confirm(id, totpNow(secret, clock.now())); return { secret, backupCodes } }

test('enrol: not active until a real code is confirmed; secret is stored encrypted', async () => {
  const s = setup(); const { secret } = await s.mfa.start('u1', 'a@b.c')
  assert.equal(await s.mfa.isEnabled('u1'), false)
  assert.notEqual(s.d.rows.get('u1').secret_enc, secret); assert.ok(!s.d.rows.get('u1').secret_enc.includes(secret))
  await assert.rejects(() => s.mfa.confirm('u1', '000000'), /not right/)
  const { backupCodes } = await s.mfa.confirm('u1', totpNow(secret, s.clock.now()))
  assert.equal(backupCodes.length, 8); s.mfa.forget('u1'); assert.equal(await s.mfa.isEnabled('u1'), true)
  assert.ok(s.d.rows.get('u1').backup_hashes.every((h) => /^[a-f0-9]{64}$/.test(h)), 'backup codes stored as hashes only')
})
test('sign-in: right code works once, same code again is refused', async () => {
  const s = setup(); const { secret } = await enrol(s)
  s.clock.adv(60_000)
  const code = totpNow(secret, s.clock.now())
  assert.equal((await s.mfa.verify('u1', code)).method, 'totp')
  await assert.rejects(() => s.mfa.verify('u1', code), /not right/)
})
test('five wrong codes lock the account, even for the right code; lock expires', async () => {
  const s = setup(); const { secret } = await enrol(s); s.clock.adv(60_000)
  for (let i = 0; i < 4; i++) await assert.rejects(() => s.mfa.verify('u1', '000000'), /not right/)
  await assert.rejects(() => s.mfa.verify('u1', '000000'), /Locked/)
  await assert.rejects(() => s.mfa.verify('u1', totpNow(secret, s.clock.now())), /Too many/)
  s.clock.adv(16 * 60_000)
  assert.equal((await s.mfa.verify('u1', totpNow(secret, s.clock.now()))).method, 'totp')
})
test('backup codes work exactly once', async () => {
  const s = setup(); const { backupCodes } = await enrol(s)
  const r = await s.mfa.verify('u1', backupCodes[0]); assert.equal(r.method, 'backup'); assert.equal(r.backupLeft, 7)
  await assert.rejects(() => s.mfa.verify('u1', backupCodes[0]), /not right/)
  assert.equal((await s.mfa.verify('u1', backupCodes[1].toUpperCase().replace('-', ''))).method, 'backup') // forgiving format
})
test('users are independent; disable removes it; unknown user is not enabled', async () => {
  const s = setup(); await enrol(s, 'u1')
  assert.equal(await s.mfa.isEnabled('u2'), false)
  await s.mfa.disable('u1'); assert.equal(await s.mfa.isEnabled('u1'), false)
  await assert.rejects(() => s.mfa.verify('u1', '123456'), /not on/)
})
test('a missing table (migration not run) does not lock people out', async () => {
  const broken = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01', message: 'relation does not exist' } }) }) }) }) }
  assert.equal(await makeMfa({ db: broken, key: 'k' }).isEnabled('u1'), false)
  const down = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '57P01', message: 'connection terminated' } }) }) }) }) }
  await assert.rejects(() => makeMfa({ db: down, key: 'k' }).isEnabled('u1'), /try again/) // other errors do NOT silently turn 2FA off
})
