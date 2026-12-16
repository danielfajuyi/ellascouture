import test from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../src/lib/analyticsCore.js'

test('source: referrers and campaign words become one tidy label; our own site and empty mean direct', () => {
  const n = (x, o) => A.normalizeSource(x, o)
  assert.equal(n('https://l.instagram.com/?u=abc'), 'instagram'); assert.equal(n('instagram.com'), 'instagram'); assert.equal(n('ig'), 'instagram'); assert.equal(n('IG'), 'instagram')
  assert.equal(n('https://m.facebook.com/'), 'facebook'); assert.equal(n('fb'), 'facebook'); assert.equal(n('https://vm.tiktok.com/x'), 'tiktok'); assert.equal(n('https://wa.me/234'), 'whatsapp')
  assert.equal(n('https://www.google.com.ng/'), 'search'); assert.equal(n('https://www.bing.com/search?q=x'), 'search'); assert.equal(n('t.co'), 'twitter'); assert.equal(n('x.com'), 'twitter')
  assert.equal(n(''), 'direct'); assert.equal(n(null), 'direct'); assert.equal(n('direct'), 'direct'); assert.equal(n('https://ellascouture.com/shop', { ownHost: 'ellascouture.com' }), 'direct'); assert.equal(n('www.ellascouture.com', { ownHost: 'ellascouture.com' }), 'direct')
  assert.equal(n('https://some-blog.example.org/post'), 'other'); assert.equal(n('newsletter'), 'email')
})
test('source: hostile or junk input can only ever become a known short label', () => {
  for (const evil of ['<script>alert(1)</script>', "'; drop table orders;--", 'a'.repeat(500), 'javascript:alert(1)', '../../etc/passwd', '😀']) { const s = A.normalizeSource(evil); assert.ok(A.isKnownSource(s), `${evil} -> ${s}`); assert.ok(s.length <= 12) }
})
test('order credit goes to the order, else its quote request, else how the customer first arrived', () => {
  const ctx = { quoteById: { q1: { source: 'instagram' } }, profileById: { c1: { source: 'google' } } }
  assert.equal(A.orderSource({ source: 'whatsapp', quote_request_id: 'q1', client_id: 'c1' }, ctx), 'whatsapp'); assert.equal(A.orderSource({ quote_request_id: 'q1', client_id: 'c1' }, ctx), 'instagram')
  assert.equal(A.orderSource({ client_id: 'c1' }, ctx), 'google'); assert.equal(A.orderSource({ client_id: 'zz' }, ctx), 'unknown')
})

const NOW = Date.parse('2026-12-14T12:00:00Z'), d = (n) => new Date(NOW - n * 86_400_000).toISOString()
const data = {
  quotes: [
    { id: 'q1', status: 'booked', source: 'instagram', created_at: d(10), submitted_at: d(10), order_id: 'o1', inputs: { silhouette: 'Mermaid', fabric: 'Lace', occasion: 'Bridal' } },
    { id: 'q2', status: 'quoted', source: 'instagram', created_at: d(8), submitted_at: d(8), order_id: 'o2', inputs: { silhouette: 'Mermaid', occasion: 'Bridal' } },
    { id: 'q3', status: 'submitted', source: 'search', created_at: d(5), submitted_at: d(5), order_id: null, inputs: { silhouette: 'A-line', fabric: 'Not sure yet' } },
    { id: 'q4', status: 'draft', source: 'search', created_at: d(3), inputs: {} },
    { id: 'q0', status: 'submitted', source: 'instagram', created_at: d(120), submitted_at: d(120), inputs: {} },
  ],
  orders: [
    { id: 'o1', created_at: d(9), status: 'deposit_paid', paid_ngn: 300000, total_ngn: 600000, quote_request_id: 'q1', client_id: 'c1', details: { silhouette: 'Mermaid', occasion: 'Bridal' }, product_id: null },
    { id: 'o2', created_at: d(7), status: 'quoted', paid_ngn: 0, total_ngn: 400000, quote_request_id: 'q2', client_id: 'c2', details: { silhouette: 'Mermaid' } },
    { id: 'o3', created_at: d(4), status: 'completed', paid_ngn: 50000, total_ngn: 50000, client_id: 'c3', product_id: 'p1', details: {} },
    { id: 'o4', created_at: d(2), status: 'cancelled', paid_ngn: 0, total_ngn: 99999, client_id: 'c3', details: {} },
    { id: 'o5', created_at: d(100), status: 'paid', paid_ngn: 70000, total_ngn: 70000, client_id: 'c3', details: {} },
  ],
  bookings: [{ id: 'b1', created_at: d(6), status: 'booked', source: 'whatsapp' }, { id: 'b2', created_at: d(6), status: 'cancelled', source: 'whatsapp' }],
  messages: [{ id: 'm1', created_at: d(2), source: 'instagram' }],
  products: [{ id: 'p1', name: 'Ankara Shirt' }],
  profiles: [{ id: 'c1', source: 'instagram' }, { id: 'c3', source: 'google' }],
}
const R = A.computeAnalytics(data, { now: NOW, days: 90 })
test('headline: enquiries = submitted quote requests + non-cancelled bookings + messages, inside the period only', () => {
  assert.equal(R.quotes, 3); assert.equal(R.bookings, 1); assert.equal(R.messages, 1); assert.equal(R.enquiries, 5) // drafts, the cancelled booking and the 120-day-old quote are excluded
})
test('funnel: started → submitted → quoted → booked, and the conversion rate from submitted', () => {
  assert.deepEqual(R.funnel, { started: 4, submitted: 3, quoted: 2, booked: 1 }); assert.equal(R.conversion, 33.3)
})
test('sources: enquiries, bookings and per-source conversion; unattributed orders are "unknown", never silently dropped', () => {
  const by = Object.fromEntries(R.sources.map((s) => [s.source, s]))
  assert.equal(by.instagram.quotes, 2); assert.equal(by.instagram.messages, 1); assert.equal(by.instagram.enquiries, 3); assert.equal(by.instagram.booked, 1); assert.equal(by.instagram.conversion, 50)
  assert.equal(by.search.quotes, 1); assert.equal(by.search.booked, 0); assert.equal(by.search.conversion, 0); assert.equal(by.whatsapp.bookings, 1); assert.equal(by.whatsapp.conversion, null) // no quotes: no rate, not 0%
  assert.equal(by.instagram.revenue, 300000) // o1 via its quote request
  assert.equal(by.google.orders, 1); assert.equal(by.google.revenue, 50000) // o3 via the customer's first-visit source
  assert.equal(R.sources[0].source, 'instagram')
  assert.equal(R.sources.reduce((s, r) => s + r.enquiries, 0), R.enquiries)
})
test('products: revenue and share per product, custom orders grouped, cancelled orders ignored', () => {
  const by = Object.fromEntries(R.products.map((p) => [p.name, p]))
  assert.equal(by['Custom orders'].orders, 2); assert.equal(by['Custom orders'].revenue, 300000); assert.equal(by['Ankara Shirt'].revenue, 50000)
  assert.equal(by['Custom orders'].share, 85.7); assert.equal(R.products[0].name, 'Custom orders'); assert.equal(by['Custom orders'].conversion, 50)
  assert.equal(R.orders, 3); assert.equal(R.revenue, 350000); assert.equal(R.booked, 2); assert.equal(R.aov, 325000) // average of 600000 and 50000
})
test('choices: demand (what people ask for) and sold (what was ordered), ignoring "Not sure yet"', () => {
  assert.deepEqual(R.demand.silhouette, [{ name: 'Mermaid', count: 2 }, { name: 'A-line', count: 1 }]); assert.deepEqual(R.demand.fabric, [{ name: 'Lace', count: 1 }])
  assert.deepEqual(R.sold.silhouette, [{ name: 'Mermaid', count: 2 }])
})
test('comparison with the previous period and a six-month trend', () => {
  assert.equal(R.change.enquiries, 400) // 5 now vs 1 in the 90 days before (the 120-day-old quote)
  assert.equal(R.trend.length, 6); assert.equal(R.trend.at(-1).month, '2026-12'); assert.equal(R.trend.reduce((s, t) => s + t.enquiries, 0), R.enquiries + 1)
  assert.equal(A.computeAnalytics(data, { now: NOW, days: 0 }).change, null) // all time has nothing to compare with
  assert.equal(A.computeAnalytics(data, { now: NOW, days: 0 }).orders, 4)
})
test('empty data is safe: zeros and nulls, never NaN or a crash', () => {
  const e = A.computeAnalytics({}, { now: NOW, days: 30 })
  assert.equal(e.enquiries, 0); assert.equal(e.conversion, null); assert.equal(e.aov, null); assert.deepEqual(e.sources, []); assert.deepEqual(e.products, []); assert.equal(e.change.revenue, null)
  assert.ok(!JSON.stringify(e).includes('NaN'))
})
