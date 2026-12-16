import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createZip, readZip, crc32, safeName } from '../src/lib/zipCore.js'
import * as E from '../src/lib/exportCore.js'

test('crc32 matches the standard check value', () => { assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926) })
test('zip: files survive a round trip, including big, empty, binary and non-English content', () => {
  const files = [{ name: 'a.txt', data: 'hello' }, { name: 'dir/big.csv', data: 'x,y\r\n'.repeat(20000) }, { name: 'empty.txt', data: '' }, { name: 'naira ₦.txt', data: 'Ọlá ₦5,000 é' }, { name: 'bin.dat', data: Buffer.from([0, 255, 1, 254, 2]) }]
  const back = readZip(createZip(files))
  assert.deepEqual(back.map((f) => f.name), files.map((f) => f.name))
  for (let i = 0; i < files.length; i++) assert.deepEqual(back[i].data, Buffer.isBuffer(files[i].data) ? files[i].data : Buffer.from(files[i].data))
})
test('zip: a standard unzip tool accepts what we write', (t) => {
  try { execFileSync('unzip', ['-v'], { stdio: 'ignore' }) } catch { return t.skip('unzip not installed') }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zt-')), 'x.zip'); fs.writeFileSync(f, createZip([{ name: 'csv/orders.csv', data: 'a,b\r\n1,2\r\n'.repeat(500) }, { name: 'manifest.json', data: '{}' }]))
  const out = execFileSync('unzip', ['-t', f]).toString(); assert.match(out, /No errors detected/)
})
test('zip: damage is detected, and unsafe names are refused', () => {
  const z = createZip([{ name: 'a.txt', data: 'hello world, hello world, hello world' }]); z[40] ^= 0xff
  assert.throws(() => readZip(z)); assert.throws(() => readZip(Buffer.from('not a zip at all, not even close.....')))
  for (const bad of ['../x', '/etc/passwd', 'a/../b', '', 'a//b', 'a\u0000b']) assert.throws(() => safeName(bad), /Unsafe/, JSON.stringify(bad))
})

test('csv: quotes, commas, newlines and accents are escaped; a BOM lets Excel read UTF-8', () => {
  const c = E.toCsv([{ a: 'x,y', b: 'say "hi"', c: 'line1\nline2', d: 'Ọlá ₦' }])
  assert.ok(c.startsWith('\uFEFF')); assert.match(c, /"x,y","say ""hi""","line1\nline2",Ọlá ₦/)
})
test('csv: text that starts like a formula is defanged, real numbers are untouched', () => {
  for (const evil of ['=HYPERLINK("http://evil","x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1']) assert.ok(E.csvCell(evil).replace(/^"/, '').startsWith("'"), evil)
  assert.equal(E.csvCell(-5000), '-5000'); assert.equal(E.csvCell(0), '0'); assert.equal(E.csvCell(true), 'true'); assert.equal(E.csvCell(null), ''); assert.equal(E.csvCell(undefined), '')
  assert.equal(E.csvCell({ a: 1 }), '"{""a"":1}"'); assert.equal(E.csvCell(['x', 'y']), '"[""x"",""y""]"')
})
test('csv: columns are the union across rows; empty tables still work', () => {
  assert.match(E.toCsv([{ a: 1 }, { b: 2 }]), /a,b\r\n1,\r\n,2/); assert.equal(E.toCsv([], ['a', 'b']), '\uFEFFa,b\r\n')
})
test('redaction: secrets and private tokens never reach a backup, on any table', () => {
  const r = E.redactRow({ id: 1, name: 'x', token: 't', share_token: 's', totp_secret: 'z', backup_codes: ['1'], p256dh: 'k', auth: 'a', password_hash: 'h' })
  assert.deepEqual(r, { id: 1, name: 'x' })
  assert.ok(E.NEVER_EXPORT.includes('admin_mfa')); assert.ok(!E.EXPORT_TABLES.some((t) => E.NEVER_EXPORT.includes(t.name)))
})
test('the table list is complete: every table in the migrations is either exported or deliberately left out', () => {
  const dir = new URL('../supabase/', import.meta.url), sql = fs.readdirSync(dir).filter((f) => /^(schema|migration_v\d+)\.sql$/.test(f)).map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n')
  const tables = [...new Set([...sql.matchAll(/create table (?:if not exists )?public\.([a-z_]+)/g)].map((m) => m[1]))]
  const known = new Set([...E.EXPORT_TABLES.map((t) => t.name), ...E.NEVER_EXPORT])
  assert.deepEqual(tables.filter((t) => !known.has(t)), [], 'a new table was added without deciding whether it is part of the backup')
})

const results = { orders: { rows: [{ id: 1, total: 5000, note: '=cmd', share_token: 'SHARE-TOKEN-VALUE-123' }, { id: 2, total: 100 }] }, profiles: { rows: [{ id: 'a', full_name: 'Amaka' }] }, reviews: { skipped: 'table missing' }, admin_mfa: { rows: [{ secret: 'MFA-SECRET-VALUE-456' }] } }
test('backup: files, manifest and checksums are produced; skipped tables are recorded, never-export tables are absent', () => {
  const { files, manifest } = E.buildBackupFiles(results, { now: new Date('2026-12-14T00:00:00Z') })
  const names = files.map((f) => f.name)
  assert.ok(names.includes('csv/orders.csv') && names.includes('json/orders.json') && names.includes('manifest.json') && names.includes('README.txt'))
  assert.ok(!names.some((n) => /admin_mfa/.test(n))); assert.equal(manifest.tables.reviews.skipped, 'table missing'); assert.equal(manifest.total_rows, 3)
  const orders = JSON.parse(files.find((f) => f.name === 'json/orders.json').data); assert.ok(!('share_token' in orders[0]))
  const all = files.map((f) => f.data).join('\n'); assert.ok(!all.includes('MFA-SECRET-VALUE-456') && !all.includes('SHARE-TOKEN-VALUE-123'), 'a secret value leaked into the backup')
})
test('verify: an intact backup passes; a changed file, a missing file or a wrong row count is caught', () => {
  const { files } = E.buildBackupFiles(results), ok = E.verifyArchive(createZip(files))
  assert.equal(ok.ok, true); assert.equal(ok.summary.rows, 3)
  const tamper = files.map((f) => (f.name === 'json/orders.json' ? { ...f, data: f.data.replace('5000', '9999') } : f))
  assert.match(E.verifyArchive(createZip(tamper)).problems.join(), /orders: json checksum/)
  assert.match(E.verifyArchive(createZip(files.filter((f) => f.name !== 'csv/profiles.csv'))).problems.join(), /profiles: csv file missing/)
  const mf = JSON.parse(files.find((f) => f.name === 'manifest.json').data); mf.tables.orders.rows = 5
  assert.equal(E.verifyArchive(createZip(files.map((f) => (f.name === 'manifest.json' ? { ...f, data: JSON.stringify(mf) } : f)))).ok, false)
  assert.equal(E.verifyArchive(createZip(files.filter((f) => f.name !== 'manifest.json'))).ok, false); assert.equal(E.verifyArchive(Buffer.from('junk')).ok, false)
})
test('retention keeps the newest N good backups and tidies week-old failures', () => {
  const runs = [1, 2, 3, 4, 5].map((i) => ({ id: `r${i}`, status: 'ok', created_at: `2026-12-0${i}T00:00:00Z` })).concat([{ id: 'bad-old', status: 'failed', created_at: '2026-11-01T00:00:00Z' }, { id: 'bad-new', status: 'failed', created_at: '2026-12-05T00:00:00Z' }])
  const gone = E.pruneList(runs, { keep: 3, now: Date.parse('2026-12-06T00:00:00Z') }).map((r) => r.id).sort()
  assert.deepEqual(gone, ['bad-old', 'r1', 'r2'])
})
test('backup status: never, fresh, or stale (too old counts as unprotected)', () => {
  const now = Date.parse('2026-12-14T00:00:00Z')
  assert.equal(E.backupStatus([], { now }).state, 'never'); assert.equal(E.backupStatus([{ status: 'failed', created_at: '2026-12-13T00:00:00Z' }], { now }).state, 'never')
  assert.equal(E.backupStatus([{ status: 'ok', created_at: '2026-12-10T00:00:00Z' }], { now }).state, 'ok')
  const s = E.backupStatus([{ status: 'ok', created_at: '2026-11-20T00:00:00Z' }], { now }); assert.equal(s.state, 'stale'); assert.equal(s.days, 24)
})
