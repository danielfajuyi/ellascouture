// Analytics: where enquiries come from and what turns into paid orders. PURE, first-party only (no tracking scripts).
export const BOOKED = ['deposit_paid', 'paid', 'confirmed', 'completed']
const DAY = 86_400_000

const MAP = [
  [/(^|\.)(instagram\.com|ig\.me)$|^l\.instagram\.com$/, 'instagram'], [/(^|\.)(facebook\.com|fb\.com|fb\.me|m\.me)$/, 'facebook'], [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)(twitter\.com|t\.co|x\.com)$/, 'twitter'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$/, 'search'],
]
const WORDS = { ig: 'instagram', insta: 'instagram', instagram: 'instagram', fb: 'facebook', facebook: 'facebook', tiktok: 'tiktok', tt: 'tiktok', wa: 'whatsapp', whatsapp: 'whatsapp', twitter: 'twitter', x: 'twitter', youtube: 'youtube', yt: 'youtube', pinterest: 'pinterest', google: 'search', search: 'search', bing: 'search', direct: 'direct', email: 'email', newsletter: 'email', referral: 'referral', friend: 'referral', other: 'other' }
export const SOURCE_LABEL = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', twitter: 'X / Twitter', youtube: 'YouTube', pinterest: 'Pinterest', search: 'Search engines', email: 'Email', referral: 'Word of mouth / links', direct: 'Direct / typed in', other: 'Other sites', unknown: 'Not recorded' }

// Turns whatever the browser saw (a referrer address, a ?utm_source= word) into one tidy label. Always a short safe slug.
export function normalizeSource(raw, { ownHost = '' } = {}) {
  let s = String(raw ?? '').trim().toLowerCase()
  if (!s) return 'direct'
  if (WORDS[s]) return WORDS[s]
  s = s.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, '').replace(/:\d+$/, '')
  if (!s) return 'direct'
  if (ownHost && (s === ownHost.replace(/^www\./, '') || s.endsWith(`.${ownHost.replace(/^www\./, '')}`))) return 'direct'
  for (const [re, name] of MAP) if (re.test(s)) return name
  if (WORDS[s.replace(/[^a-z]/g, '')]) return WORDS[s.replace(/[^a-z]/g, '')]
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? 'other' : /^[a-z0-9_-]{1,30}$/.test(s) ? 'other' : 'direct'
}
export const isKnownSource = (s) => s in SOURCE_LABEL

// Which source gets the credit for an order: its own, else the quote request it came from, else how the customer first arrived.
export function orderSource(o, { quoteById = {}, profileById = {} } = {}) {
  return o.source || quoteById[o.quote_request_id]?.source || profileById[o.client_id]?.source || 'unknown'
}
export const isBooked = (o) => BOOKED.includes(o.status) || Number(o.paid_ngn) > 0

const inWin = (iso, from, to) => { const t = Date.parse(iso); return t >= from && t < to }
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null)
const bump = (m, k, n = 1) => { if (k === undefined || k === null || String(k).trim() === '') return; m[k] = (m[k] || 0) + n }
const top = (m, n = 6) => Object.entries(m).filter(([k]) => k && k !== 'Not sure yet').sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }))

function window({ orders, quotes, bookings, messages, products, profiles }, from, to) {
  const quoteById = Object.fromEntries(quotes.map((q) => [q.id, q])), profileById = Object.fromEntries(profiles.map((p) => [p.id, p])), prodName = Object.fromEntries(products.map((p) => [p.id, p.name]))
  const qs = quotes.filter((q) => inWin(q.submitted_at || q.created_at, from, to) && q.status !== 'draft')
  const drafts = quotes.filter((q) => inWin(q.created_at, from, to))
  const bk = bookings.filter((b) => inWin(b.created_at, from, to) && b.status !== 'cancelled'), ms = messages.filter((m) => inWin(m.created_at, from, to))
  const os = orders.filter((o) => inWin(o.created_at, from, to) && o.status !== 'cancelled')
  const funnel = { started: drafts.length, submitted: qs.length, quoted: qs.filter((q) => ['quoted', 'booked'].includes(q.status) || q.order_id).length, booked: qs.filter((q) => { const o = orders.find((x) => x.id === q.order_id); return o && isBooked(o) }).length }
  const src = {}
  const row = (s) => (src[s] ||= { source: s, label: SOURCE_LABEL[s] || s, quotes: 0, bookings: 0, messages: 0, enquiries: 0, booked: 0, orders: 0, revenue: 0 })
  for (const q of qs) { const r = row(q.source || 'unknown'); r.quotes++; r.enquiries++; const o = orders.find((x) => x.id === q.order_id); if (o && isBooked(o)) r.booked++ }
  for (const b of bk) { const r = row(b.source || 'unknown'); r.bookings++; r.enquiries++ }
  for (const m of ms) { const r = row(m.source || 'unknown'); r.messages++; r.enquiries++ }
  for (const o of os) { const r = row(orderSource(o, { quoteById, profileById })); r.orders++; r.revenue += Number(o.paid_ngn) || 0 }
  const sources = Object.values(src).map((r) => ({ ...r, conversion: pct(r.booked, r.quotes) })).sort((a, b) => b.enquiries - a.enquiries || b.revenue - a.revenue)
  const prod = {}
  for (const o of os) { const k = o.product_id ? prodName[o.product_id] || 'Removed product' : 'Custom orders'; const r = (prod[k] ||= { name: k, orders: 0, revenue: 0, booked: 0 }); r.orders++; r.revenue += Number(o.paid_ngn) || 0; if (isBooked(o)) r.booked++ }
  const totalRev = Object.values(prod).reduce((s, p) => s + p.revenue, 0)
  const productRows = Object.values(prod).map((p) => ({ ...p, share: pct(p.revenue, totalRev), conversion: pct(p.booked, p.orders) })).sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)
  const demand = { silhouette: {}, fabric: {}, occasion: {} }, sold = { silhouette: {}, fabric: {}, occasion: {} }
  for (const q of qs) for (const k of Object.keys(demand)) bump(demand[k], q.inputs?.[k])
  for (const o of os) for (const k of Object.keys(sold)) bump(sold[k], o.details?.[k])
  const paid = os.filter(isBooked), aov = paid.length ? Math.round(paid.reduce((s, o) => s + (Number(o.total_ngn) || 0), 0) / paid.length) : null
  const enquiries = qs.length + bk.length + ms.length
  return { enquiries, quotes: qs.length, bookings: bk.length, messages: ms.length, orders: os.length, booked: paid.length, revenue: os.reduce((s, o) => s + (Number(o.paid_ngn) || 0), 0), aov, funnel, sources, products: productRows, demand: Object.fromEntries(Object.entries(demand).map(([k, v]) => [k, top(v)])), sold: Object.fromEntries(Object.entries(sold).map(([k, v]) => [k, top(v)])) }
}
const delta = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : null)

// days = 0 means all time. The previous period of the same length is used for "up/down" arrows.
export function computeAnalytics(data, { now = Date.now(), days = 90 } = {}) {
  const d = { orders: [], quotes: [], bookings: [], messages: [], products: [], profiles: [], ...data }
  const to = now + 1000, from = days > 0 ? now - days * DAY : 0
  const cur = window(d, from, to), prev = days > 0 ? window(d, from - days * DAY, from) : null
  const trend = []
  for (let i = 5; i >= 0; i--) { const dt = new Date(now); dt.setUTCDate(1); dt.setUTCMonth(dt.getUTCMonth() - i); const a = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), 1), b = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1); const w = window(d, a, b); trend.push({ month: new Date(a).toISOString().slice(0, 7), enquiries: w.enquiries, booked: w.booked, revenue: w.revenue }) }
  return { range: { days, from: days > 0 ? new Date(from).toISOString().slice(0, 10) : null, to: new Date(now).toISOString().slice(0, 10) }, ...cur, change: prev ? { enquiries: delta(cur.enquiries, prev.enquiries), orders: delta(cur.orders, prev.orders), revenue: delta(cur.revenue, prev.revenue) } : null, trend, conversion: pct(cur.funnel.booked, cur.funnel.submitted) }
}
