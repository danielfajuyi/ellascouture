import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ruleFor } from '../src/lib/rules.js'
import { canAny } from '../src/lib/permissions.js'
const src = (f) => fs.readFileSync(new URL(`../src/routes/${f}`, import.meta.url), 'utf8')
const allow = (staff, m, p) => { const need = ruleFor(m, p); return need ? canAny(staff, need) : staff === 'owner' }

test('backups, customer data export and analytics are owner-only', () => {
  for (const [m, p] of [['GET', '/backups'], ['POST', '/backups'], ['GET', '/backups/x/download'], ['GET', '/backups/x/verify'], ['GET', '/clients/x/export'], ['GET', '/analytics']]) {
    assert.equal(allow('owner', m, p), true, `owner ${m} ${p}`)
    for (const role of ['frontdesk', 'tailor']) assert.equal(allow(role, m, p), false, `${role} must NOT ${m} ${p}`)
  }
})
test('the customer-export rule is not swallowed by the ordinary customer rules', () => {
  assert.equal(ruleFor('GET', '/clients/abc/export'), 'backup'); assert.notEqual(ruleFor('GET', '/clients/abc'), 'backup')
})
test('there is no way to delete a backup by hand: only the retention job removes old ones', () => {
  assert.ok(!/admin\.delete\(/.test(src('backups.js')))
})
test('the scheduled backup refuses to run without the secret, and is on the Vercel schedule', () => {
  const cron = src('cron.js'), at = cron.indexOf("r.get('/backup'"); assert.ok(at > 0)
  const body = cron.slice(at, at + 500); assert.match(body, /CRON_SECRET/); assert.match(body, /Unauthorized/)
  assert.ok(JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).crons.some((c) => c.path === '/api/cron/backup'))
})
test('push: every device-subscription route needs a signed-in user; the only public one reveals just the public key', () => {
  const s = src('push.js')
  for (const m of s.matchAll(/r\.post\('\/me\/push\/[a-z]+', ([^,]+),/g)) assert.equal(m[1], 'requireAuth', 'push route without sign-in')
  assert.equal((s.match(/r\.post\('\/me\/push/g) || []).length, 3)
  assert.ok(!/PRIVATE_KEY/.test(s.slice(s.indexOf("'/push/key'"), s.indexOf("'/push/key'") + 260)), 'the private key must never be returned')
  assert.match(s, /validateSubscription/)
})
test('push is only ever sent to allow-listed push services (the server will not call arbitrary addresses)', () => {
  assert.match(fs.readFileSync(new URL('../src/lib/push.js', import.meta.url), 'utf8'), /isAllowedEndpoint\(sub\.endpoint\)/)
})
test('public forms store a tidied source label, never the raw value', () => {
  for (const f of ['public.js', 'quotes.js', 'me.js']) assert.match(src(f), /normalizeSource\(/, f)
  assert.ok(!/source: tidy\(b\.source/.test(src('quotes.js')))
})
test('analytics reads everything through the same tidy-up, so old raw referrer rows and new rows group together', () => {
  assert.match(src('analytics.js'), /normalizeSource/); assert.match(src('analytics.js'), /source: r\.source \? normalizeSource\(r\.source\) : null/)
})
test('the migration creates a PRIVATE backups bucket and protects the new tables', () => {
  const sql = fs.readFileSync(new URL('../supabase/migration_v9.sql', import.meta.url), 'utf8')
  assert.match(sql, /'backups', 'backups', false/); assert.match(sql, /backup_runs enable row level security/); assert.match(sql, /push_subscriptions enable row level security/)
})
