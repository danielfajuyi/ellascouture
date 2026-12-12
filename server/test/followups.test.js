import test from 'node:test'
import assert from 'node:assert/strict'
import { computeFollowups, render, DEFAULT_TEMPLATES } from '../src/lib/followupsCore.js'

const today = '2026-11-28', nowMs = Date.parse('2026-11-28T10:00:00Z')
const order = (o) => ({ id: 'o' + o.order_no, status: 'confirmed', stage: 'Sewing', total_ngn: 200000, paid_ngn: 0, due_date: null, created_at: '2026-11-01T10:00:00Z', archived: false, items: [{ name: 'Lace gown' }], share_token: 'tok' + o.order_no, client_id: 'c1', profiles: { full_name: 'Amaka Okonkwo', phone: '08051112233' }, ...o })
const run = (data) => computeFollowups({ nowMs, today, site: 'https://x.com', business: 'Ella’s Couture', ...data })
const kinds = (r, state = 'todo') => r.items.filter((i) => i.state === state).map((i) => i.kind).sort()

test('templates fill in names, amounts and links; empty placeholders leave no gaps', () => {
  assert.equal(render('Hi {name}, {balance_line}see you {date}.', { name: 'Amaka', balance_line: '', date: 'Fri' }), 'Hi Amaka, see you Fri.')
  assert.equal(render('Hello {name}!', {}), 'Hello!')
})
test('overdue balance → a reminder with the invoice link and the amount', () => {
  const r = run({ orders: [order({ order_no: 1, due_date: '2026-11-20', paid_ngn: 50000 })] })
  const it = r.items.find((i) => i.kind === 'balance')
  assert.ok(it); assert.equal(it.priority, 1); assert.equal(it.amount, 150000)
  assert.match(it.message, /Amaka/); assert.match(it.message, /₦150,000/); assert.match(it.message, /ORD-0001/); assert.match(it.message, /https:\/\/x\.com\/invoice\/tok1/)
  assert.match(it.message, /was due/) // the overdue wording
})
test('a ready order with a balance gets ONE message (ready), not two', () => {
  const r = run({ orders: [order({ order_no: 2, stage: 'Ready', paid_ngn: 100000, due_date: '2026-11-30' })] })
  assert.deepEqual(kinds(r), ['ready']); assert.match(r.items[0].message, /₦100,000 is outstanding/)
})
test('a ready order that is also overdue gets both', () => {
  assert.deepEqual(kinds(run({ orders: [order({ order_no: 2, stage: 'Ready', due_date: '2026-11-20' })] })), ['balance', 'ready'])
})
test('delivery: due within 3 days (not Ready), not further out; paid orders still get a delivery note without a balance line', () => {
  const r = run({ orders: [order({ order_no: 3, due_date: '2026-11-30', paid_ngn: 200000 }), order({ order_no: 4, due_date: '2026-12-20', paid_ngn: 200000 })] })
  assert.deepEqual(kinds(r), ['delivery']); assert.ok(!/outstanding/.test(r.items[0].message))
})
test('quote nudge only after the waiting period, and only if nothing was paid', () => {
  const q = (days, extra = {}) => order({ order_no: 5, status: 'quoted', created_at: `2026-11-${String(28 - days).padStart(2, '0')}T10:00:00Z`, ...extra })
  assert.deepEqual(kinds(run({ orders: [q(2)] })), [])
  assert.deepEqual(kinds(run({ orders: [q(4)] })), ['quote'])
  assert.deepEqual(kinds(run({ orders: [q(4, { paid_ngn: 1000 })] })), [])
  // the quote date, not the request date, starts the clock
  assert.deepEqual(kinds(run({ orders: [q(10)], quotedAt: { o5: '2026-11-27T10:00:00Z' } })), [])
})
test('abandoned checkout: only if left open 1h to 5 days, and still unpaid', () => {
  const o = order({ order_no: 6 })
  const p = (mins) => ({ order_id: 'o6', created_at: new Date(nowMs - mins * 60000).toISOString(), amount_ngn: 100000 })
  assert.deepEqual(kinds(run({ orders: [o], pendingPayments: [p(20)] })), [])
  assert.deepEqual(kinds(run({ orders: [o], pendingPayments: [p(180)] })), ['payment'])
  assert.deepEqual(kinds(run({ orders: [o], pendingPayments: [p(60 * 24 * 9)] })), [])
  assert.deepEqual(kinds(run({ orders: [order({ order_no: 6, paid_ngn: 200000 })], pendingPayments: [p(180)] })), [])
})
test('fittings: today and tomorrow only; cancelled and past are ignored; rescheduled shows a confirm message', () => {
  const b = (id, date, extra = {}) => ({ id, name: 'Folake', phone: '0803', type: 'Fitting session', date, slot: '14:00', status: 'confirmed', ...extra })
  const r = run({ bookings: [b('a', '2026-11-28'), b('b', '2026-11-29'), b('c', '2026-12-05'), b('d', '2026-11-29', { status: 'cancelled' }), b('e', '2026-11-20'), b('f', '2026-12-10', { rescheduled_at: '2026-11-27T09:00:00Z' })] })
  assert.deepEqual(kinds(r), ['fitting', 'fitting', 'reschedule'])
  assert.match(r.items.find((i) => i.kind === 'reschedule').message, /new fitting session time/)
})
test('birthdays: today and the next 2 days; once per year', () => {
  const ps = [{ id: 'p1', full_name: 'Ngozi Eze', phone: '08', birthday: '1990-11-28' }, { id: 'p2', full_name: 'A B', phone: '08', birthday: '1990-11-30' }, { id: 'p3', full_name: 'C D', phone: '08', birthday: '1990-12-15' }]
  assert.equal(run({ birthdays: ps }).items.filter((i) => i.kind === 'birthday').length, 2)
  const log = [{ id: 'l', kind: 'birthday', ref: 'p1:2026', channel: 'whatsapp', created_at: '2026-11-28T08:00:00Z' }]
  assert.equal(run({ birthdays: ps, log }).counts.todo, 1)
})
test('marking sent moves it to Done; it comes back after the cooldown; snooze hides it until it expires', () => {
  const o = order({ order_no: 7, due_date: '2026-11-20' }), l = (ch, ago, extra = {}) => ({ id: 'l1', kind: 'balance', ref: 'o7', channel: ch, created_at: new Date(nowMs - ago * 864e5).toISOString(), ...extra })
  assert.equal(run({ orders: [o], log: [l('whatsapp', 1)] }).items[0].state, 'done')
  assert.equal(run({ orders: [o], log: [l('whatsapp', 4)] }).items[0].state, 'todo')          // 3-day cooldown over
  assert.equal(run({ orders: [o], log: [l('snooze', 0, { snoozed_until: new Date(nowMs + 2 * 864e5).toISOString() })] }).items[0].state, 'snoozed')
  assert.equal(run({ orders: [o], log: [l('snooze', 5, { snoozed_until: new Date(nowMs - 864e5).toISOString() })] }).items[0].state, 'todo')
  const done = run({ orders: [o], log: [l('sms', 1, { sent_by_name: 'Ngozi' })] }).items[0]
  assert.equal(done.last.channel, 'sms'); assert.equal(done.last.by, 'Ngozi')
})
test('settings can switch a kind off; a customer with no phone is flagged', () => {
  const o = order({ order_no: 8, due_date: '2026-11-20', profiles: { full_name: 'No Phone', phone: '' } })
  assert.equal(run({ orders: [o] }).items[0].no_phone, true)
  assert.equal(run({ orders: [o], settings: { types: { balance: false } } }).items.length, 0)
})
test('cancelled orders never appear; todo sorts before done, urgent before relaxed', () => {
  const r = run({ orders: [order({ order_no: 9, status: 'cancelled', due_date: '2026-11-01' }), order({ order_no: 10, due_date: '2026-11-20' }), order({ order_no: 11, status: 'quoted', created_at: '2026-11-10T00:00:00Z' })] })
  assert.ok(!r.items.some((i) => i.order?.code === 'ORD-0009'))
  assert.deepEqual(r.items.map((i) => i.kind), ['balance', 'quote'])
})
test('review request: 2-30 days after delivery, only if they have not reviewed, with their private link', () => {
  const o = (d) => order({ order_no: 12, status: 'completed', delivered_on: d, total_ngn: 200000, paid_ngn: 200000 })
  assert.deepEqual(kinds(run({ orders: [o('2026-11-27')] })), [])                  // yesterday: too soon
  const r = run({ orders: [o('2026-11-24')] })
  assert.deepEqual(kinds(r), ['delivered']); assert.match(r.items[0].message, /https:\/\/x\.com\/review\/tok12/); assert.match(r.items[0].title, /Ask Amaka for a review/)
  assert.deepEqual(kinds(run({ orders: [o('2026-10-01')] })), [])                  // too long ago
  assert.deepEqual(kinds(run({ orders: [o('2026-11-24')], reviewed: ['o12'] })), []) // already reviewed
})
test('every default template renders without leftover braces', () => {
  const vars = { name: 'A', amount: '₦1', order: 'ORD-1', piece: 'Gown', date: 'Fri', time: '10:00', type: 'fitting', business: 'E', link: 'u', balance_line: '' }
  for (const [k, t] of Object.entries(DEFAULT_TEMPLATES)) assert.ok(!/[{}]/.test(render(t, vars)), k)
})
