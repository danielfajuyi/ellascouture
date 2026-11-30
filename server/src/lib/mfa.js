import { decrypt, encrypt, generateSecret, hashBackup, looksLikeBackup, newBackupCodes, otpauthUri, verifyTotp } from './totp.js'

const MAX_FAILS = 5, LOCK_MINUTES = 15
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })
// A missing table (migration not run yet) must not lock everyone out. Any other database error must not silently disable 2FA.
const tableMissing = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''))

// Two-factor logic with the database and the encryption key passed in, so it can be tested without Supabase.
export function makeMfa({ db, key, now = () => Date.now() }) {
  const cache = new Map() // userId -> { v: boolean, t }
  const TTL = 60_000

  async function row(userId) {
    const { data, error } = await db.from('admin_mfa').select('*').eq('user_id', userId).maybeSingle()
    if (error) { if (tableMissing(error)) return null; throw fail(503, 'Could not check two-step verification. Please try again.') }
    return data || null
  }
  async function isEnabled(userId) {
    const hit = cache.get(userId)
    if (hit && now() - hit.t < TTL) return hit.v
    const r = await row(userId), v = Boolean(r?.enabled)
    cache.set(userId, { v, t: now() })
    return v
  }
  const forget = (userId) => cache.delete(userId)

  // Step 1 of setup: make a secret (not active until a code from the app is confirmed).
  async function start(userId, account) {
    const existing = await row(userId)
    if (existing?.enabled) throw fail(409, 'Two-step verification is already on.')
    const secret = generateSecret()
    const { error } = await db.from('admin_mfa').upsert({ user_id: userId, secret_enc: encrypt(secret, key), enabled: false, backup_hashes: [], last_step: 0, failed: 0, locked_until: null })
    if (error) throw fail(400, tableMissing(error) ? 'Run server/supabase/migration_v5.sql in Supabase first.' : error.message)
    return { secret, uri: otpauthUri({ secret, account }) }
  }

  // Step 2: the person types a code from their app, which proves the app is set up. Returns backup codes ONCE.
  async function confirm(userId, code) {
    const r = await row(userId)
    if (!r) throw fail(400, 'Start setup first.')
    if (r.enabled) throw fail(409, 'Two-step verification is already on.')
    const step = verifyTotp(decrypt(r.secret_enc, key), code, { ms: now() })
    if (step == null) throw fail(400, 'That code is not right. Check the 6 digits in your app and try again.')
    const { codes, hashes } = newBackupCodes()
    const { error } = await db.from('admin_mfa').update({ enabled: true, enabled_at: new Date(now()).toISOString(), backup_hashes: hashes, last_step: step, failed: 0, locked_until: null }).eq('user_id', userId)
    if (error) throw fail(400, error.message)
    forget(userId)
    return { backupCodes: codes }
  }

  // Sign-in: accepts an app code or a backup code. Locks after repeated wrong tries.
  async function verify(userId, code) {
    const r = await row(userId)
    if (!r?.enabled) throw fail(400, 'Two-step verification is not on for this account.')
    if (r.locked_until && new Date(r.locked_until).getTime() > now()) {
      const mins = Math.ceil((new Date(r.locked_until).getTime() - now()) / 60000)
      throw fail(429, `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, 'mfa_locked')
    }
    const input = String(code || '').trim()
    if (looksLikeBackup(input)) {
      const h = hashBackup(input)
      if ((r.backup_hashes || []).includes(h)) {
        const left = r.backup_hashes.filter((x) => x !== h)
        await db.from('admin_mfa').update({ backup_hashes: left, failed: 0, locked_until: null }).eq('user_id', userId)
        return { method: 'backup', backupLeft: left.length }
      }
    } else {
      const step = verifyTotp(decrypt(r.secret_enc, key), input, { ms: now(), lastStep: r.last_step })
      if (step != null) {
        await db.from('admin_mfa').update({ last_step: step, failed: 0, locked_until: null }).eq('user_id', userId)
        return { method: 'totp', backupLeft: (r.backup_hashes || []).length }
      }
    }
    const failed = (r.failed || 0) + 1
    const patch = { failed }
    if (failed >= MAX_FAILS) { patch.locked_until = new Date(now() + LOCK_MINUTES * 60000).toISOString(); patch.failed = 0 }
    await db.from('admin_mfa').update(patch).eq('user_id', userId)
    throw fail(401, failed >= MAX_FAILS ? `Too many wrong codes. Locked for ${LOCK_MINUTES} minutes.` : 'That code is not right. Try again.', failed >= MAX_FAILS ? 'mfa_locked' : 'mfa_invalid')
  }

  async function disable(userId) {
    const { error } = await db.from('admin_mfa').delete().eq('user_id', userId)
    if (error && !tableMissing(error)) throw fail(400, error.message)
    forget(userId)
  }
  async function status(userId) {
    const r = await row(userId)
    return { enabled: Boolean(r?.enabled), pending: Boolean(r && !r.enabled), backupLeft: r?.enabled ? (r.backup_hashes || []).length : 0, enabledAt: r?.enabled_at || null }
  }
  async function regenerateBackup(userId) {
    const r = await row(userId)
    if (!r?.enabled) throw fail(400, 'Turn on two-step verification first.')
    const { codes, hashes } = newBackupCodes()
    await db.from('admin_mfa').update({ backup_hashes: hashes }).eq('user_id', userId)
    return { backupCodes: codes }
  }
  return { isEnabled, forget, start, confirm, verify, disable, status, regenerateBackup }
}
