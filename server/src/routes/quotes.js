import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { optionalAuth } from '../middleware/auth.js'
import { writeAudit } from '../lib/audit.js'
import { addEvent, tell } from '../lib/inbox.js'
import { getSetting } from '../lib/settings.js'
import { estimate, cleanInputs, publicOptions } from '../lib/estimatorCore.js'
import { planDates } from '../lib/timelineCore.js'
import { sendAgreement } from '../lib/agreements.js'
import { hasV7, ready } from '../lib/schema.js'
import { todayLagos } from '../lib/dates.js'
import { normalizeSource } from '../lib/analyticsCore.js'
import { pushToStaff } from '../lib/push.js'
import { cleanItems, orderCode } from '../lib/invoice.js'

const NOT_READY = 'Run server/supabase/migration_v7.sql in Supabase first (quote requests).'
const TOKEN = /^[a-f0-9]{24,64}$/
const tidy = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)
const hasTable = () => ready('quotes', 'quote_requests', 'id')

/* ------------------------- PUBLIC (no sign-in; the private link is the key) ------------------------- */
export const publicQuotes = Router()
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 80 })

async function ctx() {
  const [config, timeline, policy] = await Promise.all([getSetting('estimator'), getSetting('timeline'), getSetting('policy')])
  return { config, timeline, depositPct: Number(policy.deposit_pct) || 50, today: todayLagos() }
}
// What a visitor may see of an estimate: the range and the timing, never the price list behind it.
const publicEstimate = (e) => (e?.ok ? { ok: true, low: e.low, high: e.high, rush: e.rush, tooSoon: e.tooSoon, startBy: e.startBy, depositPct: e.depositPct, validDays: e.validDays } : { ok: false, error: e?.error })

publicQuotes.get('/quote/options', wrap(async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60')
  const c = await ctx()
  res.json({ ...publicOptions(c.config, c.depositPct), available: await hasTable() })
}))

publicQuotes.post('/quote/estimate', limiter, wrap(async (req, res) => {
  const c = await ctx()
  if (!publicOptions(c.config).enabled) return res.json({ ok: false, disabled: true })
  res.json(publicEstimate(estimate(req.body?.inputs, c)))
}))

const looksLikeEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)
const digits = (s) => String(s || '').replace(/\D/g, '')

// Create or update a draft. The first save needs contact details: that is what lets the studio follow up if it is never finished.
publicQuotes.post('/quote-requests', limiter, optionalAuth, wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, 'Quote requests are not available yet.', 503)
  const b = req.body || {}, c = await ctx()
  const name = tidy(b.name, 80), email = tidy(b.email, 120).toLowerCase(), phone = tidy(b.phone, 30)
  if (name.length < 2) return bad(res, 'Please add your name.')
  if (!(digits(phone).length >= 7 || looksLikeEmail(email))) return bad(res, 'Please add a phone number or a valid email so we can reach you.')
  if (email && !looksLikeEmail(email)) return bad(res, 'That email address does not look right.')
  const inputs = cleanInputs(b.inputs, c.config)
  const urls = (Array.isArray(b.inspiration_urls) ? b.inspiration_urls : []).filter((u) => typeof u === 'string' && /^https:\/\/[^\s]{5,480}$/.test(u)).slice(0, 10)
  const row = { name, email: email || null, phone: phone || null, inputs, inspiration_urls: urls, event_date: inputs.event_date, last_step: Math.min(9, Math.max(0, Number(b.step) || 0)), source: b.source ? normalizeSource(b.source) : null, updated_at: new Date().toISOString() }
  let cur = null
  if (b.token) { if (!TOKEN.test(String(b.token))) return bad(res, 'This link is not valid.', 404); cur = must(await db.from('quote_requests').select('id,status,client_id').eq('token', b.token).maybeSingle()); if (!cur) return bad(res, 'This link is not valid.', 404) }
  if (cur && cur.status !== 'draft') return bad(res, 'This request has already been sent. We will be in touch soon.', 409)

  const submit = b.submit === true
  let est = null
  if (publicOptions(c.config).enabled) est = estimate(inputs, c)
  if (submit) {
    if (!inputs.silhouette || !inputs.occasion) return bad(res, 'Choose a silhouette and an occasion before sending.')
    Object.assign(row, { status: 'submitted', submitted_at: new Date().toISOString() })
  }
  if (est?.ok) Object.assign(row, { estimate_low: est.low, estimate_high: est.high, estimate_basis: { lines: est.lines, rush: est.rush, tooSoon: est.tooSoon, startBy: est.startBy } })
  if (req.user?.id && !cur?.client_id) row.client_id = req.user.id
  const saved = cur ? must(await db.from('quote_requests').update(row).eq('id', cur.id).eq('status', 'draft').select('id,token,status').single()) : must(await db.from('quote_requests').insert(row).select('id,token,status').single())
  if (submit) await writeAudit({ actor: { id: req.user?.id || null, full_name: name, role: req.user ? 'client' : 'guest' }, action: 'quote.submitted', entity: 'quote_requests', entityId: saved.id, summary: `${name} sent a quote request${inputs.silhouette ? ` (${inputs.silhouette}, ${inputs.occasion || 'occasion not given'})` : ''}`, ip: req.ip })
  if (submit) await pushToStaff('quotes', { title: `New quote request · ${name}`, body: [inputs.occasion, inputs.silhouette].filter(Boolean).join(' · ') || 'Open it to see the details', url: '/admin/quotes', tag: 'quote' })
  res.status(cur ? 200 : 201).json({ token: saved.token, status: saved.status, estimate: est ? publicEstimate(est) : null })
}))

publicQuotes.get('/quote-requests/:token', limiter, wrap(async (req, res) => {
  if (!TOKEN.test(req.params.token)) return bad(res, 'This link is not valid.', 404)
  const r = must(await db.from('quote_requests').select('status,name,email,phone,inputs,inspiration_urls,last_step').eq('token', req.params.token).maybeSingle())
  if (!r) return bad(res, 'This link is not valid.', 404)
  res.json(r)
}))

/* ------------------------- ADMIN (mounted at /api/admin behind the gate) ------------------------- */
const admin = Router()
const COLS = 'id,token,client_id,name,phone,email,status,inputs,inspiration_urls,estimate_low,estimate_high,estimate_basis,event_date,source,last_step,order_id,internal_notes,submitted_at,created_at,updated_at,orders:order_id(id,order_no,status,total_ngn,paid_ngn),profiles:client_id(full_name)'

admin.get('/quote-requests', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  let q = db.from('quote_requests').select(COLS).order('updated_at', { ascending: false }).limit(300)
  if (req.query.status) q = q.eq('status', req.query.status)
  const rows = must(await q)
  res.json(rows.map(({ orders: o, profiles: p, ...r }) => ({ ...r, order: o ? { id: o.id, code: orderCode(o), status: o.status, total_ngn: o.total_ngn, paid_ngn: o.paid_ngn } : null, account_name: p?.full_name || null })))
}))

admin.patch('/quote-requests/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['status', 'internal_notes'])
  if (patch.status && !['declined', 'expired', 'submitted'].includes(patch.status)) return bad(res, 'Invalid status')
  if (patch.internal_notes !== undefined) patch.internal_notes = tidy(patch.internal_notes, 1500) || null
  res.json(must(await db.from('quote_requests').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', req.params.id).select().single()))
}))

// Turn a request into an order for a customer, optionally with a price: pricing it sends the quote for the client's approval.
admin.post('/quote-requests/:id/convert', wrap(async (req, res) => {
  if (!(await hasV7())) return bad(res, NOT_READY)
  const qr = must(await db.from('quote_requests').select('*').eq('id', req.params.id).maybeSingle())
  if (!qr) return bad(res, 'Not found', 404)
  if (qr.order_id) return bad(res, 'This request already has an order.', 409)
  const clientId = req.body?.client_id || qr.client_id
  if (!clientId) return bad(res, 'Choose or create the customer first.')
  const i = qr.inputs || {}, items = cleanItems(req.body?.items)
  const itemsTotal = items.reduce((s, x) => s + (Number(x.qty) || 1) * (Number(x.price) || 0), 0)
  const total = Number(req.body?.total_ngn) > 0 ? Number(req.body.total_ngn) : itemsTotal
  const event = qr.event_date || i.event_date || null
  const lines = items.length ? items : (total > 0 ? [{ name: [i.silhouette, i.occasion === 'Bridal' ? 'bridal gown' : 'outfit'].filter(Boolean).join(' '), qty: 1, price: total, fabric: i.fabric || '' }] : [])
  const due = event ? planDates({ eventDate: event, occasion: i.occasion, config: await getSetting('timeline') }).ready : (i.needed_by || null)
  const order = must(await db.from('orders').insert({
    client_id: clientId, type: 'custom', stage: 'Consultation', status: total > 0 ? 'quoted' : 'requested', total_ngn: total > 0 ? total : null, items: lines,
    details: { fabric: i.fabric || '', silhouette: i.silhouette || '', sleeve: i.sleeve || '', occasion: i.occasion || '', notes: [i.notes, (i.addons || []).length ? `Add-ons: ${i.addons.join(', ')}` : '', i.pieces > 1 ? `${i.pieces} pieces` : ''].filter(Boolean).join(' · ') },
    inspiration_urls: qr.inspiration_urls || [], due_date: due, event_date: event, event_name: i.event_name || null, requires_contract: i.occasion === 'Bridal', quote_request_id: qr.id,
  }).select('*, profiles(id,full_name,phone,walk_in)').single())
  await addEvent(order.id, { kind: 'created', title: 'Order created from a quote request', detail: total > 0 ? `Quoted ₦${total.toLocaleString('en-NG')}` : 'Awaiting a quote', actor: req.profile?.full_name })
  let agreement = null
  if (total > 0 && req.body?.send_quote !== false) agreement = await sendAgreement({ kind: 'quote', order, client: order.profiles, by: req.profile })
  await db.from('quote_requests').update({ status: total > 0 ? 'quoted' : 'submitted', order_id: order.id, client_id: clientId, updated_at: new Date().toISOString() }).eq('id', qr.id)
  if (!order.profiles?.walk_in && total <= 0) await tell(clientId, { title: `We received your request · ${orderCode(order)}`, body: 'The studio is preparing your quote.', link: '/dashboard/orders', kind: 'order' })
  res.status(201).json({ order, agreement })
}))
export default admin
