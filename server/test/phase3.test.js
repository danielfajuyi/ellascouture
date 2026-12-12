import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, planDates, feasibility, addDays, daysBetween, leadDaysFor } from '../src/lib/timelineCore.js'
import { estimate, cleanInputs, publicOptions, DEFAULT_ESTIMATOR } from '../src/lib/estimatorCore.js'
import { refundDue, policyText, depositFor, DEFAULT_POLICY } from '../src/lib/policyCore.js'
import * as A from '../src/lib/agreementCore.js'

const TODAY = '2026-12-09'

/* ------------------------------- timeline ------------------------------- */
test('timeline: dates run backwards from the event and stay in order (standard and bridal)', () => {
  for (const occasion of ['Wedding guest', 'Bridal']) {
    const p = planDates({ eventDate: '2027-06-01', occasion })
    const seq = [p.measurements_by, p.start_by, p.first_fitting, p.final_fitting, p.ready, p.event]
    assert.deepEqual([...seq].sort(), seq, `${occasion}: ${seq}`)
  }
  assert.equal(leadDaysFor('Bridal'), 56); assert.equal(leadDaysFor('Corporate'), 28)
  assert.equal(planDates({ eventDate: '2027-06-01', occasion: 'Bridal' }).buffer, 7)
})
test('timeline: first fitting never lands before production could have started', () => {
  const p = planDates({ eventDate: '2027-06-01', occasion: 'x', config: { lead_days: { standard: 10 }, fitting_gap_days: 30 } })
  assert.ok(daysBetween(p.start_by, p.first_fitting) >= 5)
})
test('timeline: plenty of time → on track with a "book by" action', () => {
  const t = buildTimeline({ event_date: '2027-06-01', occasion: 'Bridal', stage: 'Consultation', status: 'quoted' }, { today: TODAY })
  assert.equal(t.status, 'on_track'); assert.equal(t.action, 'book'); assert.match(t.headline, /Book by/)
})
test('timeline: booking window closing soon → tight; passed but rush still possible → at risk; far too late → impossible', () => {
  const p = planDates({ eventDate: '2027-03-20', occasion: 'Bridal' })
  const tight = buildTimeline({ event_date: '2027-03-20', occasion: 'Bridal', stage: 'Consultation', status: 'quoted' }, { today: addDays(p.start_by, -3) })
  assert.equal(tight.status, 'tight')
  const risk = buildTimeline({ event_date: '2027-03-20', occasion: 'Bridal', stage: 'Consultation', status: 'quoted' }, { today: addDays(p.start_by, 10) })
  assert.equal(risk.status, 'at_risk'); assert.equal(risk.action, 'rush')
  const no = buildTimeline({ event_date: '2027-03-20', occasion: 'Bridal', stage: 'Consultation', status: 'quoted' }, { today: addDays(p.ready, -5) })
  assert.equal(no.status, 'impossible'); assert.equal(no.action, 'call')
})
test('timeline: once production has started the verdict follows the stage, not the booking date', () => {
  const base = { event_date: '2027-03-20', occasion: 'Bridal', status: 'confirmed', production_started_on: '2027-01-18' }
  const p = planDates({ eventDate: '2027-03-20', occasion: 'Bridal' })
  const mid = addDays(p.start_by, 28) // halfway through production
  assert.equal(buildTimeline({ ...base, stage: 'Fitting phase' }, { today: mid }).status, 'on_track')
  assert.equal(buildTimeline({ ...base, stage: 'Consultation' }, { today: mid }).status, 'at_risk') // nothing done at the halfway point
  assert.equal(buildTimeline({ ...base, stage: 'Ready' }, { today: mid }).status, 'on_track')
})
test('timeline: milestone states (done / late / soon / upcoming) and manual overrides', () => {
  const o = { event_date: '2027-03-20', occasion: 'Bridal', stage: 'Sewing', status: 'confirmed', timeline_overrides: { first_fitting: '2027-02-01' } }
  const t = buildTimeline(o, { today: '2027-01-30', measurementsDone: true })
  const m = Object.fromEntries(t.milestones.map((x) => [x.key, x]))
  assert.equal(m.measurements_by.state, 'done'); assert.equal(m.start_by.state, 'done')
  assert.equal(m.first_fitting.date, '2027-02-01'); assert.equal(m.first_fitting.overridden, true); assert.equal(m.first_fitting.state, 'soon')
  assert.equal(m.event.state, 'upcoming')
  assert.equal(buildTimeline({ ...o, timeline_overrides: { first_fitting: 'garbage' } }, { today: '2027-01-30' }).milestones.find((x) => x.key === 'first_fitting').overridden, false) // junk overrides are ignored
})
test('timeline: no event date or a bad date → nothing to show; a past event is "past"', () => {
  assert.equal(buildTimeline({ stage: 'Sewing' }, { today: TODAY }), null)
  assert.equal(buildTimeline({ event_date: 'soon' }, { today: TODAY }), null)
  assert.equal(buildTimeline({ event_date: '2026-11-01', stage: 'Ready', status: 'confirmed' }, { today: TODAY }).status, 'past')
})
test('feasibility: normal, rush, too soon, unknown', () => {
  assert.equal(feasibility({ eventDate: '2027-06-01', today: TODAY, occasion: 'Other' }).rush, false)
  const r = feasibility({ eventDate: addDays(TODAY, 3 + 20), today: TODAY, occasion: 'Other' })
  assert.equal(r.rush, true); assert.equal(r.tooSoon, false)
  assert.equal(feasibility({ eventDate: addDays(TODAY, 8), today: TODAY, occasion: 'Other' }).tooSoon, true)
  assert.equal(feasibility({ today: TODAY }).known, false)
  assert.equal(feasibility({ neededBy: addDays(TODAY, 20), today: TODAY, occasion: 'Other' }).rush, true) // "needed by" has no buffer
})

/* ------------------------------- estimator ------------------------------- */
const pick = { silhouette: 'Mermaid', fabric: 'Lace', occasion: 'Wedding guest', sleeve: 'Sleeveless' }
const E = (over = {}, ctx = {}) => estimate({ ...pick, ...over }, { today: TODAY, ...ctx })
test('estimator: a range around the mid price, rounded outwards to the step', () => {
  const r = E()
  assert.equal(r.ok, true); assert.equal(r.mid, Math.round(220000 * 1.25))   // 275,000
  assert.equal(r.low, 240000); assert.equal(r.high, 310000)                   // 275k ± 12% = 242k..308k → 240k / 310k
  assert.ok(r.low <= r.mid && r.mid <= r.high)
})
test('estimator: occasion multiplier, sleeves and add-ons are itemised and add up', () => {
  const r = E({ occasion: 'Bridal', sleeve: 'Long', addons: ['train', 'beading', 'bogus'] })
  const sum = r.lines.reduce((s, l) => s + l.amount, 0)
  assert.equal(sum, r.mid); assert.ok(!r.lines.some((l) => /bogus/.test(l.label)))
  assert.ok(r.lines.some((l) => l.label === 'Train')); assert.ok(r.lines.some((l) => /Long sleeves/.test(l.label)))
})
test('estimator: extra pieces are cheaper; rush adds a surcharge only when the build time does not fit', () => {
  const one = E().mid, two = E({ pieces: 2 }).mid
  assert.equal(two, one + Math.round(one * 0.8))
  const normal = E({ event_date: '2027-08-01' }), rush = E({ event_date: addDays(TODAY, 3 + 20) }), soon = E({ event_date: addDays(TODAY, 6) })
  assert.equal(normal.rush, false); assert.equal(rush.rush, true); assert.ok(rush.mid > normal.mid)
  assert.equal(rush.lines.at(-1).label, 'Rush production'); assert.equal(soon.tooSoon, true)
  assert.equal(normal.startBy != null, true)
})
test('estimator: unknown or missing choices are refused, never guessed; junk inputs are cleaned', () => {
  assert.equal(E({ silhouette: 'Spaceship' }).ok, false)
  assert.equal(estimate({}, { today: TODAY }).ok, false)
  const c = cleanInputs({ ...pick, pieces: 99, event_date: 'nope', addons: 'train', notes: 'x'.repeat(5000) })
  assert.equal(c.pieces, 6); assert.equal(c.event_date, null); assert.deepEqual(c.addons, []); assert.equal(c.notes.length, 1500)
  assert.equal(cleanInputs({ ...pick, pieces: -3 }).pieces, 1)
})
test('estimator: the public options never carry prices, and the estimator is OFF until reviewed', () => {
  const o = publicOptions(DEFAULT_ESTIMATOR)
  assert.equal(o.enabled, false)
  assert.ok(!/\d{4,}/.test(JSON.stringify(o.addons)), 'add-on prices leaked')
  assert.equal(publicOptions({ enabled: true }).enabled, false) // enabled but not reviewed
  assert.equal(publicOptions({ enabled: true, reviewed: true }).enabled, true)
})

/* ------------------------------- policy ------------------------------- */
test('policy: the clause printed in the contract comes from the same numbers as the refund', () => {
  const t = policyText({ deposit_pct: 30, cooling_off_hours: 24, by_stage: { Sewing: 10 } })
  assert.match(t, /30%/); assert.match(t, /24 hours/); assert.match(t, /Sewing 10%/)
})
test('policy: deposit is rounded UP to the next ₦100 and never exceeds the total', () => {
  assert.equal(depositFor(333333, { deposit_pct: 50 }), 166700); assert.equal(depositFor(100, { deposit_pct: 100 }), 100); assert.equal(depositFor(0, {}), 0)
})
test('refund: studio cancels → everything back; nothing paid → nothing back', () => {
  assert.equal(refundDue({ paid: 300000, total: 600000, stage: 'Sewing', cancelledBy: 'studio' }).amount, 300000)
  assert.equal(refundDue({ paid: 0, total: 600000 }).amount, 0)
})
test('refund: inside the cooling-off window and before work → full refund; later → by stage, deposit kept', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')
  assert.equal(refundDue({ paid: 300000, total: 600000, stage: 'Consultation', agreedAt: '2026-12-09T12:00:00Z', now }).amount, 300000)
  assert.notEqual(refundDue({ paid: 300000, total: 600000, stage: 'Consultation', agreedAt: '2026-12-01T12:00:00Z', now }).amount, 300000) // outside the window
  // paid 450k of 600k, deposit 300k kept, 150k beyond it, Fabric sourcing refunds 50% of that
  const r = refundDue({ paid: 450000, total: 600000, stage: 'Fabric sourcing', agreedAt: '2026-11-01T00:00:00Z', now })
  assert.equal(r.amount, 75000); assert.equal(r.percent, 50); assert.match(r.reason, /₦375,000/)
  assert.equal(refundDue({ paid: 450000, total: 600000, stage: 'Sewing', agreedAt: '2026-11-01T00:00:00Z', now }).amount, 0)
})
test('refund: a refundable deposit changes the base; an unknown stage refunds nothing rather than guessing', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')
  assert.equal(refundDue({ paid: 300000, total: 600000, stage: 'Pattern drafting', agreedAt: '2026-11-01T00:00:00Z', now, policy: { deposit_refundable: true } }).amount, 75000)
  assert.equal(refundDue({ paid: 300000, total: 600000, stage: 'Mystery', agreedAt: '2026-11-01T00:00:00Z', now }).amount, 0)
})

/* ------------------------------- agreements ------------------------------- */
const order = { id: 'o1', order_no: 7, total_ngn: 600000, event_date: '2027-03-20', requires_contract: true, details: { silhouette: 'Mermaid', fabric: 'Lace' }, items: [{ name: 'Bridal gown', qty: 1, price: 600000, fabric: 'Lace' }] }
const mk = (snapshot, over = {}) => ({ id: 'a1', kind: 'quote', status: 'pending', snapshot, snapshot_hash: A.hashSnapshot(snapshot), expires_at: '2027-01-01T00:00:00Z', ...over })
const NOW = '2026-12-09T10:00:00Z'

test('hash: key order does not matter; any change to the content changes the fingerprint; tampering is detected', () => {
  assert.equal(A.hashSnapshot({ a: 1, b: { c: 2, d: [1, 2] } }), A.hashSnapshot({ b: { d: [1, 2], c: 2 }, a: 1 }))
  assert.notEqual(A.hashSnapshot({ a: 1 }), A.hashSnapshot({ a: 2 }))
  const snap = A.buildQuoteSnapshot(order, { now: NOW }), a = mk(snap)
  assert.equal(A.verifyHash(a), true)
  assert.equal(A.verifyHash({ ...a, snapshot: { ...snap, total_ngn: 1 } }), false)
})
test('quote snapshot freezes price, deposit and validity', () => {
  const s = A.buildQuoteSnapshot(order, { depositPct: 50, validDays: 14, now: NOW })
  assert.equal(s.total_ngn, 600000); assert.equal(s.deposit_ngn, 300000); assert.equal(s.valid_until, '2026-12-23'); assert.equal(s.order_code, 'ORD-0007'); assert.equal(s.items[0].name, 'Bridal gown')
})
test('contract snapshot: merges the order, price, deposit, date and the policy clause; no placeholders left over', () => {
  const s = A.buildContractSnapshot({ order, client: { full_name: 'Amaka Okonkwo' } })
  for (const want of ['Amaka Okonkwo', 'ORD-0007', '₦600,000', '₦300,000', '20 March 2027', 'cooling-off', 'Bridal gown (Lace)']) assert.ok(s.text.includes(want), `missing ${want}`)
  assert.ok(!/\{\w+\}/.test(s.text), 'unmerged placeholder')
  assert.equal(s.deposit_ngn, 300000)
  assert.match(A.buildContractSnapshot({ order: { ...order, event_date: null }, client: {} }).text, /to be confirmed/)
})
test('design snapshot de-duplicates and caps images', () => {
  const s = A.buildDesignSnapshot(order, ['a', 'a', '', ...Array.from({ length: 30 }, (_, i) => `i${i}`)])
  assert.equal(s.images.length, 12); assert.equal(new Set(s.images).size, 12)
})
const respond = (over) => A.validateResponse({ agreement: mk(A.buildQuoteSnapshot(order, { now: NOW })), action: 'agree', typed_name: 'Amaka Okonkwo', consent: true, expectedName: 'Amaka Okonkwo', ip: '1.2.3.4', userAgent: 'UA', now: NOW, ...over })
test('respond: agreeing needs the tick box and the right name; evidence is recorded', () => {
  const ok = respond()
  assert.equal(ok.ok, true); assert.equal(ok.patch.status, 'agreed'); assert.equal(ok.patch.signer_name, 'Amaka Okonkwo'); assert.equal(ok.patch.ip, '1.2.3.4'); assert.equal(ok.patch.name_match, true); assert.equal(ok.patch.consent_text, A.CONSENT.quote)
  assert.equal(respond({ consent: false }).ok, false)
  assert.equal(respond({ consent: 'yes' }).ok, false) // must be a real true
  assert.equal(respond({ typed_name: '' }).ok, false)
  assert.equal(respond({ typed_name: 'Someone Else' }).ok, false)
  assert.equal(respond({ typed_name: 'amaka OKONKWO' }).ok, true)  // case-insensitive
  assert.equal(respond({ typed_name: 'Amaka N.' }).ok, true)       // any one name part of theirs
  assert.equal(respond({ typed_name: 'Àmaka' }).ok, true)          // accents ignored
})
test('respond: design sign-off needs only the tick box; contracts accept an optional drawn signature, nothing else', () => {
  const d = mk(A.buildDesignSnapshot(order, []), { kind: 'design' })
  const r = A.validateResponse({ agreement: d, action: 'agree', consent: true, expectedName: 'Amaka', now: NOW })
  assert.equal(r.ok, true); assert.equal(r.patch.signer_name, null)
  const c = mk(A.buildContractSnapshot({ order, client: {} }), { kind: 'contract' })
  const png = 'data:image/png;base64,iVBORw0KGgo='
  assert.equal(A.validateResponse({ agreement: c, action: 'agree', consent: true, typed_name: 'Amaka Okonkwo', expectedName: 'Amaka Okonkwo', signature_image: png, now: NOW }).patch.signature_image, png)
  assert.equal(A.validateResponse({ agreement: c, action: 'agree', consent: true, typed_name: 'Amaka Okonkwo', expectedName: 'Amaka Okonkwo', signature_image: 'data:text/html;base64,PHNjcmlwdD4=', now: NOW }).ok, false)
  assert.equal(A.validateResponse({ agreement: c, action: 'agree', consent: true, typed_name: 'Amaka Okonkwo', expectedName: 'Amaka Okonkwo', signature_image: `data:image/png;base64,${'A'.repeat(130000)}`, now: NOW }).ok, false)
})
test('respond: declining or asking for changes needs no signature; "changes" needs words', () => {
  assert.equal(respond({ action: 'decline', consent: false, typed_name: '' }).patch.status, 'declined')
  assert.equal(respond({ action: 'changes', reason: '' }).ok, false)
  const c = respond({ action: 'changes', reason: 'Lower the neckline please', consent: false })
  assert.equal(c.patch.status, 'declined'); assert.equal(c.patch.change_request, 'Lower the neckline please'); assert.equal(c.patch.decline_reason, null)
})
test('respond: a closed or expired agreement can never be answered (no second signature, no late signature)', () => {
  const snap = A.buildQuoteSnapshot(order, { now: NOW })
  for (const status of ['agreed', 'declined', 'superseded', 'expired']) assert.equal(A.validateResponse({ agreement: mk(snap, { status }), action: 'agree', consent: true, typed_name: 'Amaka Okonkwo', expectedName: 'Amaka Okonkwo', now: NOW }).ok, false, status)
  const late = A.validateResponse({ agreement: mk(snap, { expires_at: '2026-12-01T00:00:00Z' }), action: 'agree', consent: true, typed_name: 'Amaka Okonkwo', expectedName: 'Amaka Okonkwo', now: NOW })
  assert.equal(late.ok, false); assert.equal(late.status, 410); assert.equal(late.expire, true)
  assert.equal(A.validateResponse({ agreement: null, action: 'agree', now: NOW }).status, 404)
  assert.equal(A.validateResponse({ agreement: mk(snap), action: 'dance', now: NOW }).ok, false)
})
test('state machine: only pending can move; nothing leaves a closed state', () => {
  assert.equal(A.canTransition('pending', 'agreed'), true)
  for (const from of ['agreed', 'declined', 'expired', 'superseded']) for (const to of A.STATUSES) assert.equal(A.canTransition(from, to), false, `${from}→${to}`)
})
test('changedSince: a price or date change after agreeing is flagged; unchanged is not', () => {
  const q = mk(A.buildQuoteSnapshot(order, { now: NOW }), { status: 'agreed' })
  assert.equal(A.changedSince(q, order), null)
  assert.deepEqual(A.changedSince(q, { ...order, total_ngn: 650000 }), { field: 'price', was: 600000, now: 650000 })
  const c = mk(A.buildContractSnapshot({ order, client: {} }), { kind: 'contract', status: 'agreed' })
  assert.equal(A.changedSince(c, { ...order, event_date: '2027-04-01' }).field, 'event_date')
  assert.equal(A.changedSince(mk(q.snapshot, { status: 'pending' }), { ...order, total_ngn: 1 }), null) // only agreed ones matter
})
test('contract gate: bridal order blocked until signed; owner override needs a real reason; other orders unaffected', () => {
  assert.equal(A.contractGate({ requires_contract: false }, []).ok, true)
  assert.equal(A.contractGate(order, []).ok, false)
  assert.equal(A.contractGate(order, [{ kind: 'contract', status: 'pending' }]).ok, false)
  assert.equal(A.contractGate(order, [{ kind: 'quote', status: 'agreed' }]).ok, false)
  assert.equal(A.contractGate(order, [{ kind: 'contract', status: 'agreed' }]).ok, true)
  assert.equal(A.contractGate(order, [], { override: true, reason: '' }).ok, false)
  assert.deepEqual(A.contractGate(order, [], { override: true, reason: 'Signed on paper' }), { ok: true, overridden: true })
})

/* ------------------------------- follow-ups (phase 3) ------------------------------- */
import { computeFollowups, KINDS, DEFAULT_TEMPLATES } from '../src/lib/followupsCore.js'
const FU_TODAY = '2026-12-09', FU_NOW = Date.parse('2026-12-09T10:00:00Z')
const fuOrder = (o) => ({ id: 'o' + o.order_no, status: 'quoted', stage: 'Consultation', total_ngn: 600000, paid_ngn: 0, due_date: null, created_at: '2026-11-01T10:00:00Z', archived: false, items: [{ name: 'Bridal gown' }], share_token: 'tok', client_id: 'c1', details: { occasion: 'Bridal' }, profiles: { full_name: 'Amaka Okonkwo', phone: '0805', walk_in: false }, ...o })
const fu = (d) => computeFollowups({ nowMs: FU_NOW, today: FU_TODAY, site: 'https://x.com', business: 'Ella’s Couture', ...d })
const ofKind = (r, k) => r.items.filter((i) => i.kind === k)

test('follow-ups: the new kinds are registered with templates', () => {
  for (const k of ['quote_draft', 'approval', 'event']) { assert.ok(KINDS.includes(k), k); assert.ok(DEFAULT_TEMPLATES[k], k) }
})
test('quote draft: contact given, not finished, 3+ hours old → nudge with the resume link; too fresh, too old, finished or no contact → none', () => {
  const d = (o) => ({ id: 'd1', token: 'abc123', status: 'draft', name: 'Ngozi Eze', phone: '08031112222', email: null, inputs: { silhouette: 'Mermaid', occasion: 'Bridal' }, order_id: null, updated_at: '2026-12-09T05:00:00Z', ...o })
  const it = ofKind(fu({ quoteDrafts: [d()] }), 'quote_draft')[0]
  assert.ok(it); assert.match(it.message, /Ngozi/); assert.match(it.message, /https:\/\/x\.com\/quote\/abc123/); assert.match(it.message, /Mermaid bridal gown/); assert.equal(it.order, null)
  assert.equal(ofKind(fu({ quoteDrafts: [d({ updated_at: '2026-12-09T09:00:00Z' })] }), 'quote_draft').length, 0) // 1h old: still typing
  assert.equal(ofKind(fu({ quoteDrafts: [d({ updated_at: '2026-11-01T09:00:00Z' })] }), 'quote_draft').length, 0) // gone cold
  assert.equal(ofKind(fu({ quoteDrafts: [d({ status: 'submitted' })] }), 'quote_draft').length, 0)
  assert.equal(ofKind(fu({ quoteDrafts: [d({ order_id: 'o9' })] }), 'quote_draft').length, 0)
  assert.equal(ofKind(fu({ quoteDrafts: [d({ phone: null, email: null })] }), 'quote_draft').length, 0)
  assert.equal(ofKind(fu({ quoteDrafts: [d()], settings: { types: { quote_draft: false } } }), 'quote_draft').length, 0)
})
test('approval: a pending agreement older than 2 days nudges once; a pending QUOTE replaces the old "unanswered quote" nudge', () => {
  const o = fuOrder({ order_no: 1 }), ag = (x) => ({ id: 'a1', kind: 'quote', order_id: 'o1', status: 'pending', sent_at: '2026-12-05T10:00:00Z', expires_at: '2027-01-01T00:00:00Z', ...x })
  const r = fu({ orders: [o], agreements: [ag()] })
  assert.equal(ofKind(r, 'approval').length, 1); assert.equal(ofKind(r, 'quote').length, 0)
  assert.match(ofKind(r, 'approval')[0].message, /quote for ORD-0001/); assert.match(ofKind(r, 'approval')[0].message, /dashboard\/agreements\/a1/)
  assert.equal(ofKind(fu({ orders: [o], agreements: [ag({ sent_at: '2026-12-08T10:00:00Z' })] }), 'approval').length, 0) // sent yesterday
  assert.equal(ofKind(fu({ orders: [o], agreements: [ag({ expires_at: '2026-12-01T00:00:00Z' })] }), 'approval').length, 0)
  assert.equal(ofKind(fu({ orders: [fuOrder({ order_no: 1, profiles: { full_name: 'Walk In', phone: '1', walk_in: true } })], agreements: [ag()] }), 'approval').length, 0) // no login to open the link
  assert.equal(ofKind(fu({ orders: [o], agreements: [ag({ kind: 'contract' })] }), 'approval')[0].priority, 2)
  assert.equal(ofKind(fu({ orders: [o], agreements: [ag()], settings: { types: { approval: false } } }), 'quote').length, 1) // switch approvals off and the old nudge returns
})
test('event: booking window closing or closed for an UNSTARTED order → nudge; on track, started or past → none', () => {
  const p = planDates({ eventDate: '2027-03-20', occasion: 'Bridal' })
  const ev = (todayStr, o = {}) => computeFollowups({ nowMs: Date.parse(`${todayStr}T10:00:00Z`), today: todayStr, site: 'https://x.com', orders: [fuOrder({ order_no: 2, event_date: '2027-03-20', event_name: 'Wedding', ...o })] })
  const tight = ofKind(ev(addDays(p.start_by, -3)), 'event')[0]
  assert.ok(tight); assert.match(tight.message, /Wedding is \d+ days away/); assert.match(tight.message, /we need your deposit by/)
  assert.match(ofKind(ev(addDays(p.start_by, 10)), 'event')[0].message, /rush production/)
  assert.match(ofKind(ev(addDays(p.ready, -5)), 'event')[0].message, /call us/)
  assert.equal(ofKind(ev('2026-12-09'), 'event').length, 0)                                                 // plenty of time
  assert.equal(ofKind(ev(addDays(p.start_by, 10), { status: 'confirmed', stage: 'Sewing', paid_ngn: 300000 }), 'event').length, 0) // production under way
  assert.equal(ofKind(ev('2027-04-01'), 'event').length, 0)                                                 // event passed
  assert.equal(ofKind(ev(addDays(p.start_by, 10), { event_date: null }), 'event').length, 0)
})

/* ------------------------------- permissions for the new endpoints ------------------------------- */
import fs from 'node:fs'
import { ruleFor } from '../src/lib/rules.js'
import { canAny } from '../src/lib/permissions.js'
import { redactOrder } from '../src/lib/scopeCore.js'
const allow = (staff, m, p) => { const need = ruleFor(m, p); return need ? canAny(staff, need) : staff === 'owner' }
test('phase 3 endpoints: owner and front desk work with quotes and agreements; only the owner edits contract templates', () => {
  const fd = [['GET', '/quote-requests'], ['PATCH', '/quote-requests/x1'], ['POST', '/quote-requests/x1/convert'], ['GET', '/orders/x1/agreements'], ['POST', '/orders/x1/agreements'], ['GET', '/agreements'], ['GET', '/agreements/x1'], ['POST', '/agreements/x1/void'], ['POST', '/agreements/x1/record'], ['GET', '/contract-templates']]
  for (const [m, p] of fd) { assert.equal(allow('owner', m, p), true, `owner ${m} ${p}`); assert.equal(allow('frontdesk', m, p), true, `front desk ${m} ${p}`) }
  for (const [m, p] of [['POST', '/contract-templates'], ['PATCH', '/contract-templates/x1'], ['PUT', '/settings/estimator'], ['PUT', '/settings/policy'], ['PUT', '/settings/timeline']]) { assert.equal(allow('owner', m, p), true, `owner ${m} ${p}`); assert.equal(allow('frontdesk', m, p), false, `front desk must NOT ${m} ${p}`) }
})
test('phase 3 endpoints: a tailor sees no quotes, agreements, contracts or prices; they may read the timeline of their assigned orders', () => {
  for (const [m, p] of [['GET', '/quote-requests'], ['POST', '/quote-requests/x1/convert'], ['GET', '/orders/x1/agreements'], ['POST', '/orders/x1/agreements'], ['GET', '/agreements'], ['GET', '/agreements/x1'], ['POST', '/agreements/x1/record'], ['GET', '/contract-templates'], ['POST', '/contract-templates']]) assert.equal(allow('tailor', m, p), false, `tailor must NOT ${m} ${p}`)
  assert.equal(allow('tailor', 'GET', '/orders/x1/timeline'), true)
})
test('agreements are a permanent record: there is no delete route anywhere, admin or client', () => {
  const src = ['agreements.js', 'quotes.js'].map((f) => fs.readFileSync(new URL(`../src/routes/${f}`, import.meta.url), 'utf8')).join('\n')
  assert.ok(!/\.delete\(\s*'\/(orders\/:id\/)?agreements/.test(src))
  const sql = fs.readFileSync(new URL('../supabase/migration_v7.sql', import.meta.url), 'utf8')
  assert.match(sql, /before update or delete on public\.agreements/) // and the database refuses it too
})
test('tailor view of an order carries the event date but still no prices, and no agreement text', () => {
  const o = { id: 'o1', order_no: 3, stage: 'Sewing', total_ngn: 600000, paid_ngn: 300000, share_token: 's', internal_notes: 'n', event_date: '2027-03-20', event_name: 'Wedding', requires_contract: true, items: [{ name: 'Gown', qty: 1, price: 600000 }], profiles: { full_name: 'Amaka', phone: '0805' }, details: {} }
  const r = redactOrder(o)
  assert.equal(r.event_date, '2027-03-20'); assert.equal(r.event_name, 'Wedding')
  for (const leak of ['600000', '300000', '0805']) assert.ok(!JSON.stringify(r).includes(leak), `leaked ${leak}`)
})
test('config sanitisers: junk saved in Settings cannot break the estimator, timeline or policy', async () => {
  const { cleanConfig: ce } = await import('../src/lib/estimatorCore.js'), { cleanConfig: ct } = await import('../src/lib/timelineCore.js'), { cleanPolicy } = await import('../src/lib/policyCore.js')
  const c = ce({ silhouettes: { Ball: 'abc', '': 5, Good: '250000' }, fabrics: { Silk: 99, Lace: -4 }, addons: [{ label: 'Hand Beading!', price: 'x' }, { label: '' }], spread_pct: 999, round_to: 1, enabled: 'yes', valid_days: 0 })
  assert.deepEqual(c.silhouettes, { Ball: 0, Good: 250000 }); assert.deepEqual(c.fabrics, { Silk: 5, Lace: 0.1 })
  assert.deepEqual(c.addons, [{ key: 'hand-beading', label: 'Hand Beading!', price: 0 }]); assert.equal(c.spread_pct, 50); assert.equal(c.round_to, 100); assert.equal(c.enabled, false); assert.equal(c.valid_days, 1)
  const t = ct({ lead_days: { Bridal: 'x', Prom: 20 }, soon_days: 500 }); assert.equal(t.lead_days.standard, 28); assert.equal(t.lead_days.Bridal, 28); assert.equal(t.lead_days.Prom, 20); assert.equal(t.soon_days, 14)
  const p = cleanPolicy({ deposit_pct: 500, by_stage: { Sewing: 'lots', Consultation: 55 }, deposit_refundable: 'true' })
  assert.equal(p.deposit_pct, 100); assert.equal(p.by_stage.Consultation, 55); assert.equal(p.by_stage.Sewing, 0); assert.equal(p.deposit_refundable, false)
})
test('offline evidence is labelled as recorded by the studio, never as a click-to-sign', () => {
  const e = A.offlineEvidence({ method: 'paper', note: 'Signed at fitting', staffName: 'Ella', signerName: 'Amaka Okonkwo', kind: 'contract', now: NOW })
  assert.equal(e.status, 'agreed'); assert.match(e.consent_text, /Recorded by Ella/); assert.match(e.consent_text, /on a signed paper copy/); assert.equal(e.signer_name, 'Amaka Okonkwo'); assert.equal(e.ip, null); assert.equal(e.name_match, null)
  assert.equal(A.offlineEvidence({ kind: 'design', signerName: 'x' }).signer_name, null)
})
