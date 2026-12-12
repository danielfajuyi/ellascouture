import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as M from '../src/lib/measureCore.js'
import * as R from '../src/lib/repeatCore.js'
import * as D from '../src/lib/moodCore.js'
import * as L from '../src/lib/libraryCore.js'

/* ------------------------------- self-measurement ------------------------------- */
const good = { Bust: '34', Waist: '27', Hips: '37', Height: '65' }
test('measure: inches are converted to centimetres and rounded to 1 decimal; centimetres pass through', () => {
  const r = M.cleanSelfMeasurements(good, 'in')
  assert.equal(r.ok, true); assert.equal(r.values.Bust, 86.4); assert.equal(r.values.Height, 165.1)
  assert.deepEqual(M.cleanSelfMeasurements({ Bust: '90', Waist: '70', Hips: '98', Height: '168' }, 'cm').values, { Bust: 90, Waist: 70, Hips: 98, Height: 168 })
  assert.equal(M.cleanSelfMeasurements({ ...good, Bust: '34,5' }, 'in').values.Bust, 87.6) // a comma decimal works
})
test('measure: the core four are required; empty fields are simply skipped', () => {
  const r = M.cleanSelfMeasurements({ Bust: '34', Waist: '', Neck: '14' }, 'in')
  assert.equal(r.ok, false); assert.match(r.errors.at(-1).error, /Waist, Hips, Height/)
  assert.equal(M.cleanSelfMeasurements({ ...good, Neck: '' }, 'in').ok, true)
  assert.ok(!('Neck' in M.cleanSelfMeasurements({ ...good, Neck: '' }, 'in').values))
})
test('measure: the wrong unit is caught by the plausible range, with a message that names the unit', () => {
  const r = M.cleanSelfMeasurements({ ...good, Height: '165' }, 'in') // 165 inches = 419 cm
  assert.equal(r.ok, false); assert.match(r.errors[0].error, /Height of 165 in looks too large.*inches/)
  const s = M.cleanSelfMeasurements({ Bust: '34', Waist: '27', Hips: '37', Height: '65' }, 'cm') // 34 cm bust
  assert.equal(s.ok, false); assert.match(s.errors[0].error, /too small.*centimetres/)
})
test('measure: junk is refused, never guessed (letters, negatives, 4+ digits, three decimals)', () => {
  for (const bad of ['abc', '-5', '12345', '34.123', '3 4', '34in', '0x10']) assert.equal(M.cleanSelfMeasurements({ ...good, Bust: bad }, 'in').ok, bad === '3 4' ? true : false, bad)
})
test('measure: odd combinations raise warnings for the fitting, not errors', () => {
  const r = M.cleanSelfMeasurements({ ...good, Waist: '40', Underbust: '36' }, 'in')
  assert.equal(r.ok, true); assert.ok(r.warnings.some((w) => /Waist/.test(w))); assert.ok(r.warnings.some((w) => /Underbust/.test(w)))
  assert.equal(M.cleanSelfMeasurements(good, 'in').warnings.length, 0)
})
test('measure: unknown fields are ignored; custom field lists are honoured', () => {
  assert.ok(!('Hax' in M.cleanSelfMeasurements({ ...good, Hax: '10' }, 'in').values))
  const custom = [{ key: 'Bust' }, { key: 'Cape length' }]
  const r = M.cleanSelfMeasurements({ Bust: '34', 'Cape length': '40' }, 'in', custom) // no Waist/Hips/Height in this studio's list, so not demanded
  assert.equal(r.ok, true); assert.equal(r.values['Cape length'], 101.6)
  assert.equal(M.fieldsOf([]), M.DEFAULT_FIELDS); assert.equal(M.fieldsOf(null), M.DEFAULT_FIELDS)
})
test('measure: every default field has a how-to and a plausible range; the default list matches the app', () => {
  for (const f of M.DEFAULT_FIELDS) { assert.ok(M.GUIDE[f.key], `guide for ${f.key}`); assert.ok(M.PLAUSIBLE_CM[f.key], `range for ${f.key}`) }
  const client = fs.readFileSync(new URL('../../client/src/lib/constants.js', import.meta.url), 'utf8')
  const keys = [...client.slice(client.indexOf('MEASURE_FIELDS = ['), client.indexOf('export const fieldLabel')).matchAll(/key: '([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(M.DEFAULT_FIELDS.map((f) => f.key), keys, 'server and client measurement fields have drifted apart')
})
test('measure: a pending request that has run out of time reads as expired', () => {
  assert.equal(M.requestState({ status: 'pending', expires_at: '2026-01-01T00:00:00Z' }, Date.parse('2026-02-01')), 'expired')
  assert.equal(M.requestState({ status: 'pending', expires_at: '2026-03-01T00:00:00Z' }, Date.parse('2026-02-01')), 'pending')
  assert.equal(M.requestState({ status: 'submitted', expires_at: '2020-01-01T00:00:00Z' }), 'submitted')
})

/* ------------------------------- repeat / alteration ------------------------------- */
const src = { id: 's1', order_no: 3, client_id: 'u1', type: 'custom', status: 'completed', product_id: null, created_at: '2026-01-10T00:00:00Z', items: [{ name: 'Mermaid gown', qty: 1, price: 600000, fabric: 'Lace', colour: 'Ivory' }], details: { silhouette: 'Mermaid', fabric: 'Lace', notes: 'Low back' }, measurements: { Bust: 86 }, inspiration_urls: ['https://x/a.jpg'] }
const NOW = Date.parse('2026-12-11T00:00:00Z')
test('repeat: only the owner of a DELIVERED order can copy it; other kinds and strangers are refused', () => {
  assert.equal(R.eligibility(src, 'u1', 'repeat').ok, true)
  assert.equal(R.eligibility(src, 'u2', 'repeat').status, 404)
  assert.equal(R.eligibility({ ...src, status: 'confirmed' }, 'u1', 'repeat').status, 409)
  assert.equal(R.eligibility(src, 'u1', 'hack').status, 400)
  assert.equal(R.eligibility(null, 'u1', 'repeat').status, 404)
})
test('repeat: tapping twice returns the open request instead of creating a second one', () => {
  const e = R.eligibility(src, 'u1', 'repeat', [{ id: 'n1', order_kind: 'repeat', status: 'requested' }])
  assert.equal(e.ok, true); assert.equal(e.duplicate.id, 'n1')
  assert.equal(R.eligibility(src, 'u1', 'repeat', [{ id: 'n1', order_kind: 'repeat', status: 'completed' }]).duplicate, undefined) // an old one is done: a new one is fine
  assert.equal(R.eligibility(src, 'u1', 'alteration', [{ id: 'n1', order_kind: 'repeat', status: 'requested' }]).duplicate, undefined) // different kind
})
test('repeat: copies the piece with prices cleared, keeps the link back, and uses the freshest measurements', () => {
  const b = R.buildRepeatOrder(src, { kind: 'repeat', latestProfile: { values: { Bust: 88, Waist: 70 }, created_at: '2026-11-01T00:00:00Z' }, now: NOW })
  assert.equal(b.ok, true); const r = b.row
  assert.equal(r.status, 'requested'); assert.equal(r.order_kind, 'repeat'); assert.equal(r.repeat_of, 's1'); assert.equal(r.client_id, 'u1'); assert.equal(r.total_ngn, null)
  assert.equal(r.items[0].name, 'Mermaid gown'); assert.equal(r.items[0].price, 0); assert.deepEqual(r.measurements, { Bust: 88, Waist: 70 })
  assert.equal(r.details.copy_of, 'ORD-0003'); assert.equal(r.details.silhouette, 'Mermaid'); assert.match(r.details.notes, /Original notes: Low back/); assert.deepEqual(r.inspiration_urls, ['https://x/a.jpg'])
  assert.equal(b.stale, false); assert.match(b.eventTitle, /Repeat order requested from ORD-0003/)
})
test('repeat: falls back to the order’s own measurements; flags anything 6+ months old for re-measuring', () => {
  const b = R.buildRepeatOrder(src, { kind: 'repeat', now: NOW })
  assert.deepEqual(b.row.measurements, { Bust: 86 }); assert.equal(b.stale, true); assert.equal(b.ageMonths, 11); assert.match(b.row.details.measurement_source, /ORD-0003/)
  const none = R.buildRepeatOrder({ ...src, measurements: {} }, { kind: 'repeat', now: NOW })
  assert.equal(none.stale, false); assert.equal(none.row.details.measurement_source, 'none on file')
})
test('alteration: needs a description, copies no inspiration, and keeps the event date only if valid', () => {
  assert.equal(R.buildRepeatOrder(src, { kind: 'alteration', note: 'hi' }).ok, false)
  const b = R.buildRepeatOrder(src, { kind: 'alteration', note: 'Take in the waist by 2cm', eventDate: '2027-02-14', now: NOW })
  assert.equal(b.ok, true); assert.equal(b.row.order_kind, 'alteration'); assert.deepEqual(b.row.inspiration_urls, []); assert.equal(b.row.event_date, '2027-02-14'); assert.match(b.row.details.notes, /Take in the waist/)
  assert.equal(R.buildRepeatOrder(src, { kind: 'alteration', note: 'Take in the waist', eventDate: 'soon', now: NOW }).row.event_date, null)
})

/* ------------------------------- moodboard ------------------------------- */
test('moodboard: a pin needs an https photo; notes are trimmed; the board has a size limit', () => {
  assert.equal(D.cleanPin({ image_url: 'http://x/y.jpg' }).ok, false); assert.equal(D.cleanPin({}).ok, false); assert.equal(D.cleanPin({ image_url: 'javascript:alert(1)' }).ok, false)
  const p = D.cleanPin({ image_url: 'https://res.cloudinary.com/x/a.jpg', note: `  love   this\n neckline ${'x'.repeat(400)}` })
  assert.equal(p.ok, true); assert.ok(p.row.note.startsWith('love this neckline')); assert.equal(p.row.note.length, D.LIMITS.note)
  assert.equal(D.cleanPin({ image_url: 'https://x.com/a.jpg' }, { count: D.LIMITS.pins }).ok, false)
})
test('moodboard: comments must say something, and are capped', () => {
  assert.equal(D.cleanComment({ body: '   ' }).ok, false)
  assert.equal(D.cleanComment({ body: 'x'.repeat(900) }).row.body.length, D.LIMITS.comment)
  assert.equal(D.cleanComment({ body: 'ok' }, { count: D.LIMITS.comments }).ok, false)
})
test('moodboard: people remove their own pins; managers any; nobody else’s', () => {
  const pin = { id: 'p1', author_id: 'u1' }
  assert.equal(D.canRemovePin({ userId: 'u1' }, pin), true); assert.equal(D.canRemovePin({ userId: 'u2' }, pin), false); assert.equal(D.canRemovePin({ userId: 'u2', manager: true }, pin), true); assert.equal(D.canRemovePin({ userId: 'u1' }, null), false)
})
test('moodboard: comments attach to the right pin, oldest first', () => {
  const r = D.attachComments([{ id: 'a' }, { id: 'b' }], [{ pin_id: 'a', created_at: '2026-01-02', body: 'two' }, { pin_id: 'a', created_at: '2026-01-01', body: 'one' }, { pin_id: 'b', created_at: '2026-01-01', body: 'x' }])
  assert.deepEqual(r[0].comments.map((c) => c.body), ['one', 'two']); assert.equal(r[1].comments.length, 1)
})

/* ------------------------------- design library ------------------------------- */
const items = [
  { id: '1', title: 'Mermaid bridal bodice', kind: 'pattern', tags: ['mermaid', 'lace', 'bridal'], fabric: 'Lace', notes: 'Boning at the side seams', created_at: '2026-03-01' },
  { id: '2', title: 'A-line skirt block', kind: 'pattern', tags: ['a-line'], fabric: 'Satin', notes: '', created_at: '2026-02-01' },
  { id: '3', title: 'Ivory silk swatch', kind: 'swatch', tags: ['silk', 'ivory'], fabric: 'Silk', notes: 'Supplier: Lagos Island', created_at: '2026-04-01' },
  { id: '4', title: 'Old mermaid sketch', kind: 'sketch', tags: ['mermaid'], archived: true, created_at: '2025-01-01' },
]
test('library: tags are lower-cased, de-duplicated, cleaned and capped', () => {
  assert.deepEqual(L.normalizeTags('Mermaid, LACE,  mermaid ,Bridal!!'), ['mermaid', 'lace', 'bridal'])
  assert.equal(L.normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`)).length, 12); assert.deepEqual(L.normalizeTags(''), [])
})
test('library: an item needs a title; bad types, links and oversized text are handled', () => {
  assert.equal(L.cleanItem({ title: '  ' }).ok, false)
  const c = L.cleanItem({ title: 'Bodice', kind: 'weird', images: ['http://x/a.jpg', 'https://x/a.jpg', 'https://x/a.jpg'], notes: 'n'.repeat(5000) })
  assert.equal(c.row.kind, 'pattern'); assert.deepEqual(c.row.images, ['https://x/a.jpg']); assert.equal(c.row.notes.length, 4000)
  assert.equal(L.cleanItem({ kind: 'weird' }, { partial: true }).ok, false); assert.deepEqual(L.cleanItem({ archived: true }, { partial: true }).row, { archived: true })
})
test('library: search needs every word; filters by type and tag; archived items stay hidden unless asked for', () => {
  const ids = (o) => L.filterLibrary(items, o).map((i) => i.id)
  assert.deepEqual(ids({ q: 'mermaid' }), ['1']); assert.deepEqual(ids({ q: 'mermaid boning' }), ['1']); assert.deepEqual(ids({ q: 'mermaid satin' }), [])
  assert.deepEqual(ids({ kind: 'swatch' }), ['3']); assert.deepEqual(ids({ tags: ['LACE'] }), ['1']); assert.deepEqual(ids({ q: 'lagos' }), ['3']) // finds text inside notes
  assert.deepEqual(ids({ archived: true }), ['4']); assert.deepEqual(ids({}), ['1', '2', '3'])
})
test('library: an order’s details suggest the best-matching patterns first', () => {
  const o = { details: { silhouette: 'Mermaid', fabric: 'Lace', occasion: 'Bridal', sleeve: 'Not sure yet' } }
  assert.deepEqual(L.tagsFromOrder(o), ['mermaid', 'lace', 'bridal'])
  assert.deepEqual(L.suggestFor(o, items).map((i) => i.id), ['1']) // archived and unrelated items never appear
  assert.deepEqual(L.suggestFor({ details: {} }, items), [])
})
test('library: saving a finished order to the library carries its tags, fabric and photos', () => {
  const r = L.fromOrder({ order_no: 3, details: { silhouette: 'Mermaid', fabric: 'Lace', occasion: 'Bridal', notes: 'Low back' }, inspiration_urls: ['https://x/a.jpg'] }, { images: ['https://x/b.jpg'] })
  assert.equal(r.ok, true); assert.equal(r.row.title, 'Mermaid bridal gown'); assert.deepEqual(r.row.tags, ['mermaid', 'lace', 'bridal']); assert.equal(r.row.fabric, 'Lace'); assert.match(r.row.notes, /From ORD-0003/); assert.equal(r.row.images.length, 2)
})

/* ------------------------------- permissions ------------------------------- */
import { ruleFor } from '../src/lib/rules.js'
import { canAny } from '../src/lib/permissions.js'
import { computeFollowups } from '../src/lib/followupsCore.js'
const allow = (staff, m, p) => { const need = ruleFor(m, p); return need ? canAny(staff, need) : staff === 'owner' }
test('measurement requests: owner and front desk only; a tailor never contacts customers', () => {
  for (const [m, p] of [['GET', '/measurement-requests'], ['POST', '/measurement-requests'], ['PATCH', '/measurement-requests/x']]) { assert.equal(allow('owner', m, p), true); assert.equal(allow('frontdesk', m, p), true); assert.equal(allow('tailor', m, p), false, `tailor ${m} ${p}`) }
})
test('moodboard: everyone who works on orders can view and comment; the handler still limits a tailor to their own orders', () => {
  for (const staff of ['owner', 'frontdesk', 'tailor']) for (const [m, p] of [['GET', '/orders/x/moodboard'], ['POST', '/orders/x/moodboard/pins'], ['POST', '/mood-pins/x/comments'], ['DELETE', '/mood-pins/x']]) assert.equal(allow(staff, m, p), true, `${staff} ${m} ${p}`)
  const src = fs.readFileSync(new URL('../src/routes/moodboard.js', import.meta.url), 'utf8')
  assert.equal((src.match(/assertOrderAccess/g) || []).length >= 5, true, 'every staff moodboard route must check the tailor is assigned')
})
test('library: everyone can look things up; only owner and front desk change it; tailors cannot attach or edit', () => {
  for (const staff of ['owner', 'frontdesk', 'tailor']) for (const [m, p] of [['GET', '/library'], ['GET', '/orders/x/library']]) assert.equal(allow(staff, m, p), true, `${staff} ${m} ${p}`)
  for (const [m, p] of [['POST', '/library'], ['PATCH', '/library/x'], ['POST', '/library/from-order/x'], ['POST', '/orders/x/library'], ['DELETE', '/orders/x/library/y']]) { assert.equal(allow('owner', m, p), true); assert.equal(allow('frontdesk', m, p), true); assert.equal(allow('tailor', m, p), false, `tailor ${m} ${p}`) }
})
test('library: there is no way to delete an item, only to archive it (past orders keep their references)', () => {
  const src = fs.readFileSync(new URL('../src/routes/library.js', import.meta.url), 'utf8')
  assert.ok(!/admin\.delete\('\/library/.test(src))
})
test('self-service endpoints use the signed-in customer, never an id from the request', () => {
  const me = fs.readFileSync(new URL('../src/routes/me.js', import.meta.url), 'utf8'), mood = fs.readFileSync(new URL('../src/routes/moodboard.js', import.meta.url), 'utf8')
  assert.match(me, /\.eq\('client_id', req\.user\.id\)/)
  assert.ok(mood.includes("ownedOrder(req.user.id"))
})

/* ------------------------------- follow-up: measurement reminder ------------------------------- */
test('follow-up: a measurement link left unanswered for 3+ days is nudged; fresh, filled-in or expired ones are not', () => {
  const run = (m, extra = {}) => computeFollowups({ nowMs: Date.parse('2026-12-11T10:00:00Z'), today: '2026-12-11', site: 'https://x.com', measureRequests: [{ id: 'm1', token: 'tok123', client_id: 'c1', order_id: null, status: 'pending', created_at: '2026-12-07T10:00:00Z', expires_at: '2027-01-06T00:00:00Z', profiles: { full_name: 'Amaka Okonkwo', phone: '0805' }, ...m }], ...extra }).items.filter((i) => i.kind === 'measure')
  const it = run({})[0]
  assert.ok(it); assert.match(it.message, /Amaka/); assert.match(it.message, /https:\/\/x\.com\/measure\/tok123/)
  assert.equal(run({ created_at: '2026-12-10T10:00:00Z' }).length, 0)
  assert.equal(run({ status: 'submitted' }).length, 0)
  assert.equal(run({ expires_at: '2026-12-01T00:00:00Z' }).length, 0)
  assert.equal(run({}, { settings: { types: { measure: false } } }).length, 0)
})
