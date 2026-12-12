import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAdmin } from '../middleware/auth.js'
import { sendSms, sendWhatsApp, normalizePhone } from '../lib/messaging.js'
import { notifyPhone } from '../lib/notify.js'
import { addEvent, tell } from '../lib/inbox.js'
import { orderCode, cleanItems } from '../lib/invoice.js'
import { assertOrderAccess, myNames, redactOrder } from '../lib/scope.js'
import { cleanInvoiceOptions } from '../lib/invoiceOptions.js'
import { hasV7, hasAgreements } from '../lib/schema.js'
import { getSetting } from '../lib/settings.js'
import { buildTimeline } from '../lib/timelineCore.js'
import { contractGate, changedSince } from '../lib/agreementCore.js'
import { todayLagos } from '../lib/dates.js'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const OVERRIDE_KEYS = ['measurements_by', 'start_by', 'first_fitting', 'final_fitting', 'ready']

const r = Router()
r.use(requireAdmin)

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => ymd(new Date())
const monthStart = () => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)) }
const num = (v, d = 0) => (v === '' || v == null ? d : Number(v))

// ---- Overview
r.get('/stats', wrap(async (_req, res) => {
  const in7 = new Date(); in7.setDate(in7.getDate() + 7)
  const [orders, mats, books] = await Promise.all([
    db.from('orders').select('id,status,type,stage,created_at,total_ngn,profiles(full_name),products(name)').order('created_at', { ascending: false }),
    db.from('materials').select('stock,reorder_level'),
    db.from('bookings').select('id').gte('date', today()).lte('date', ymd(in7)).neq('status', 'cancelled'),
  ])
  const tx1 = await db.from('transactions').select('type,amount_ngn').gte('occurred_on', monthStart())
  const t = !tx1.error ? (tx1.data || []) : ((await db.from('transactions').select('type,amount_ngn').gte('created_at', monthStart())).data || [])
  const o = orders.data || []
  const m = mats.data || []
  const b = books.data || []
  const income = t.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount_ngn), 0)
  const expenses = t.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount_ngn), 0)
  res.json({
    requests: o.filter((x) => x.status === 'requested').length,
    awaitingPayment: o.filter((x) => ['quoted', 'pending_payment', 'deposit_paid'].includes(x.status)).length,
    active: o.filter((x) => !['completed', 'cancelled'].includes(x.status)).length,
    lowStock: m.filter((x) => Number(x.stock) <= Number(x.reorder_level)).length,
    income, expenses, net: income - expenses,
    bookings7: b.length,
    recent: o.slice(0, 6),
  })
}))

// ---- Orders
r.get('/orders', wrap(async (req, res) => {
  const tailor = req.staff === 'tailor'
  const build = (cols) => { let q = db.from('orders').select(cols).order('created_at', { ascending: false }); if (tailor) q = q.in('assigned_to', names); return q }
  const names = tailor ? await myNames(req) : []
  if (tailor && !names.length) return res.json([])
  let r1 = await build('*, profiles(full_name, phone, email), products(name), fitting_media(*)')
  if (r1.error) r1 = await build('*, profiles(full_name, phone, email), products(name)') // older databases without fitting_media
  const rows = must(r1)
  if (!tailor) return res.json(rows)
  // A tailor gets what they need to make the piece: design, measurements, notes. No prices, payments or contact details.
  const { data: fits } = await db.from('measurement_profiles').select('client_id,values,created_at').in('client_id', [...new Set(rows.map((o) => o.client_id))]).order('created_at', { ascending: false })
  const latest = {}
  for (const f of fits || []) if (!latest[f.client_id]) latest[f.client_id] = f.values
  res.json(rows.map((o) => ({ ...redactOrder(o), fit: latest[o.client_id] || null })))
}))
r.patch('/orders/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['stage', 'status', 'due_date', 'assigned_to', 'total_ngn', 'items', 'internal_notes', 'archived', 'priority', 'delivered_on', 'details', 'event_date', 'event_name', 'requires_contract', 'timeline_overrides'])
  if (req.staff === 'tailor') { await assertOrderAccess(req, req.params.id); for (const k of Object.keys(patch)) if (k !== 'stage') delete patch[k] }
  const opts = cleanInvoiceOptions(req.body || {}) // invoice currency / language
  if (opts.error) return bad(res, opts.error)
  if (req.staff !== 'tailor') Object.assign(patch, opts.patch)
  for (const k of ['due_date', 'delivered_on', 'event_date']) if (patch[k] === '') patch[k] = null
  const v7Fields = ['event_date', 'event_name', 'requires_contract', 'timeline_overrides'].filter((k) => k in patch)
  if (v7Fields.length) {
    if (!(await hasV7())) return bad(res, 'Run server/supabase/migration_v7.sql in Supabase first (event dates).')
    if (patch.event_date && !ISO.test(patch.event_date)) return bad(res, 'Enter the event date as a valid date.')
    if ('event_name' in patch) patch.event_name = String(patch.event_name || '').trim().slice(0, 80) || null
    if ('requires_contract' in patch) patch.requires_contract = patch.requires_contract === true
    if ('timeline_overrides' in patch) patch.timeline_overrides = Object.fromEntries(Object.entries(patch.timeline_overrides && typeof patch.timeline_overrides === 'object' ? patch.timeline_overrides : {}).filter(([k, v]) => OVERRIDE_KEYS.includes(k) && ISO.test(v)))
  }
  if (patch.assigned_to === '') patch.assigned_to = null
  if (patch.items !== undefined) {
    patch.items = cleanItems(patch.items)
    const t = patch.items.reduce((s, i) => s + i.qty * i.price, 0)
    if (t > 0 && patch.total_ngn === undefined) patch.total_ngn = t // line items drive the price unless it is set by hand
  }
  if (patch.total_ngn !== undefined) patch.total_ngn = Number(patch.total_ngn) > 0 ? Number(patch.total_ngn) : null
  const before = must(await db.from('orders').select('stage,status,total_ngn,client_id,order_no,id,products(name),details,profiles(full_name,phone,walk_in)').eq('id', req.params.id).maybeSingle())
  if (!before) return bad(res, 'Order not found', 404)
  if (patch.total_ngn && !patch.status && before.status === 'requested') patch.status = 'quoted' // pricing a request = sending a quote
  if (patch.status === 'completed' && !patch.delivered_on) patch.delivered_on = new Date().toISOString().slice(0, 10)
  const updated = must(await db.from('orders').update(patch).eq('id', req.params.id).select().single())
  let agreementWarning = null
  if (patch.total_ngn !== undefined && Number(patch.total_ngn || 0) !== Number(before.total_ngn || 0) && (await hasAgreements())) {
    // A quote that was waiting for an answer is now out of date: withdraw it (the client cannot accept a stale price anyway).
    const stale = await db.from('agreements').update({ status: 'superseded' }).eq('order_id', before.id).eq('status', 'pending').in('kind', ['quote', 'contract']).select('id,kind')
    const agreed = (await db.from('agreements').select('id,kind,snapshot,status').eq('order_id', before.id).eq('status', 'agreed').in('kind', ['quote', 'contract'])).data || []
    const moved = agreed.filter((a) => changedSince(a, updated))
    if (stale.data?.length) await addEvent(before.id, { kind: 'agreement', title: 'Pending quote withdrawn because the price changed', actor: req.profile?.full_name })
    if (moved.length) { agreementWarning = `The client already ${moved.some((a) => a.kind === 'contract') ? 'signed a contract' : 'accepted a quote'} at ₦${Number(moved[0].snapshot.total_ngn).toLocaleString('en-NG')}. Send a new one so the agreement matches the new price.`; await addEvent(before.id, { kind: 'agreement', title: 'Price changed after the client agreed', detail: `Was ₦${Number(moved[0].snapshot.total_ngn).toLocaleString('en-NG')}`, actor: req.profile?.full_name }) }
  }
  const actor = req.profile?.full_name, piece = before.products?.name || before.details?.silhouette || 'outfit', code = orderCode(before)
  if (patch.stage && patch.stage !== before.stage) {
    await addEvent(before.id, { kind: 'stage', title: `Moved to ${patch.stage}`, detail: `From ${before.stage}`, actor })
    await tell(before.client_id, { title: `${code} · ${patch.stage}`, body: `Your ${piece} has moved to the “${patch.stage}” stage.`, link: '/dashboard/orders', kind: 'stage' })
  }
  if (patch.status && patch.status !== before.status) {
    await addEvent(before.id, { kind: 'status', title: `Status: ${String(patch.status).replace('_', ' ')}`, actor })
    if (patch.status === 'quoted') await tell(before.client_id, { title: `Your quote is ready · ${code}`, body: `₦${Number(updated.total_ngn || 0).toLocaleString()}. You can pay from your dashboard.`, link: '/dashboard/payments', kind: 'quote' })
    if (patch.status === 'completed') await tell(before.client_id, { title: `${code} is complete`, body: 'Thank you for choosing Ella’s Couture.', link: '/dashboard/orders', kind: 'stage' })
  } else if (patch.total_ngn && Number(patch.total_ngn) !== Number(before.total_ngn || 0)) {
    await addEvent(before.id, { kind: 'quote', title: `Price set to ₦${Number(patch.total_ngn).toLocaleString()}`, actor })
  }
  let notified = null
  if (req.body?.notify && patch.stage && patch.stage !== before.stage && before.profiles?.phone) {
    const name = before.profiles.full_name || 'there'
    notified = await notifyPhone(before.profiles.phone, {
      text: `Hello ${name}, your ${piece} is now at the \"${patch.stage}\" stage. Ella’s Couture`,
      template: process.env.WHATSAPP_STAGE_TEMPLATE, params: [name, piece, patch.stage],
    })
  }
  res.json(req.staff === 'tailor' ? redactOrder({ ...updated, notified }) : { ...updated, notified, agreement_warning: agreementWarning })
}))
// Confirm: deduct materials atomically. If none are given, a product's bill of materials is used.
r.post('/orders/:id/confirm', wrap(async (req, res) => {
  // Bridal-style orders need a signed contract first (skipped until migration_v7.sql has been run).
  const gateOrder = (await hasV7()) ? (await db.from('orders').select('id,requires_contract,production_started_on').eq('id', req.params.id).maybeSingle()).data : null
  if (gateOrder?.requires_contract) {
    const ag = (await hasAgreements()) ? (await db.from('agreements').select('kind,status').eq('order_id', gateOrder.id)).data || [] : []
    const wantsOverride = Boolean(req.body?.override_reason) && req.staff === 'owner'
    const g = contractGate(gateOrder, ag, { override: wantsOverride, reason: req.body?.override_reason })
    if (!g.ok) return res.status(409).json({ error: g.error, code: 'contract_required' })
    if (g.overridden) await addEvent(gateOrder.id, { kind: 'agreement', title: 'Production started without a signed contract', detail: String(req.body.override_reason).slice(0, 200), actor: req.profile?.full_name })
  }
  let items = (Array.isArray(req.body?.materials) ? req.body.materials : []).filter((m) => m.material_id && Number(m.qty) > 0)
  if (!items.length) {
    const o = must(await db.from('orders').select('product_id').eq('id', req.params.id).maybeSingle())
    if (o?.product_id) items = must(await db.from('product_materials').select('material_id,qty').eq('product_id', o.product_id))
  }
  const { error } = await db.rpc('confirm_order', { p_order: req.params.id, p_items: items })
  if (error) return bad(res, error.message.includes('materials_stock_check') ? 'Not enough stock for one of the materials.' : error.message)
  if (gateOrder && !gateOrder.production_started_on) await db.from('orders').update({ production_started_on: todayLagos() }).eq('id', gateOrder.id) // starts the event countdown clock
  res.json({ ok: true, deducted: items.length })
}))
r.get('/orders/:id/timeline', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  if (!(await hasV7())) return res.json({ timeline: null })
  const o = must(await db.from('orders').select('id,event_date,event_name,stage,status,paid_ngn,details,production_started_on,timeline_overrides,client_id,requires_contract').eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const [cfg, m] = await Promise.all([getSetting('timeline'), db.from('measurement_profiles').select('id', { count: 'exact', head: true }).eq('client_id', o.client_id)])
  res.json({ event_date: o.event_date, event_name: o.event_name, requires_contract: o.requires_contract, timeline: buildTimeline({ ...o, occasion: o.details?.occasion }, { today: todayLagos(), config: cfg, measurementsDone: (m.count || 0) > 0, depositPaid: Number(o.paid_ngn) > 0 }) })
}))
r.post('/orders/:id/media', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  const { url, kind, caption } = req.body || {}
  if (!url) return bad(res, 'Missing file')
  const row = must(await db.from('fitting_media').insert({ order_id: req.params.id, url, kind: kind === 'video' ? 'video' : 'image', caption }).select().single())
  const o = await db.from('orders').select('client_id,order_no,id').eq('id', req.params.id).maybeSingle()
  if (o.data) {
    await addEvent(o.data.id, { kind: 'media', title: kind === 'video' ? 'New fitting video' : 'New fitting photo', actor: req.profile?.full_name })
    await tell(o.data.client_id, { title: 'New fitting media', body: `Fresh ${kind === 'video' ? 'video' : 'photos'} for ${orderCode(o.data)} are in your media vault.`, link: '/dashboard/orders', kind: 'media' })
  }
  res.status(201).json(row)
}))
r.delete('/media/:id', wrap(async (req, res) => {
  if (req.staff === 'tailor') { const m = await db.from('fitting_media').select('order_id').eq('id', req.params.id).maybeSingle(); if (m.data) await assertOrderAccess(req, m.data.order_id) }
  must(await db.from('fitting_media').delete().eq('id', req.params.id)); res.json({ ok: true }) }))

// ---- Products (+ bill of materials)
const PRODUCT_FIELDS = ['slug', 'name', 'category', 'description', 'price_ngn', 'images', 'sizes', 'custom_fit', 'in_stock']
r.get('/products', wrap(async (_req, res) => {
  res.json(must(await db.from('products').select('*, product_materials(material_id, qty)').order('created_at', { ascending: false })))
}))
r.post('/products', wrap(async (req, res) => {
  res.status(201).json(must(await db.from('products').insert(pick(req.body, PRODUCT_FIELDS)).select().single()))
}))
r.patch('/products/:id', wrap(async (req, res) => {
  res.json(must(await db.from('products').update(pick(req.body, PRODUCT_FIELDS.slice(1))).eq('id', req.params.id).select().single()))
}))
r.delete('/products/:id', wrap(async (req, res) => {
  const { error } = await db.from('products').delete().eq('id', req.params.id)
  if (error) return bad(res, error.code === '23503' ? 'This product has orders. Mark it out of stock instead.' : error.message)
  res.json({ ok: true })
}))
r.put('/products/:id/bom', wrap(async (req, res) => {
  const items = (req.body?.items || []).filter((i) => i.material_id && Number(i.qty) > 0)
  must(await db.from('product_materials').delete().eq('product_id', req.params.id))
  if (items.length) must(await db.from('product_materials').insert(items.map((i) => ({ product_id: req.params.id, material_id: i.material_id, qty: Number(i.qty) }))))
  res.json({ ok: true })
}))

// ---- Inventory
r.get('/materials', wrap(async (req, res) => {
  const rows = must(await db.from('materials').select('*').order('name'))
  res.json(req.staff === 'tailor' ? rows.map(({ unit_cost_ngn, ...m }) => m) : rows)
}))
r.post('/materials', wrap(async (req, res) => {
  const row = pick(req.body, ['name', 'category', 'unit', 'stock', 'reorder_level', 'unit_cost_ngn', 'notes', 'vendor_id', 'reorder_qty'])
  if (!row.name?.trim()) return bad(res, 'Enter a material name')
  for (const k of ['stock', 'reorder_level', 'unit_cost_ngn', 'reorder_qty']) if (k in row) row[k] = num(row[k])
  if (!row.vendor_id) delete row.vendor_id
  const m = must(await db.from('materials').insert(row).select().single())
  if (Number(m.stock) > 0) await db.from('stock_movements').insert({ material_id: m.id, delta: m.stock, reason: 'Opening stock' })
  res.status(201).json(m)
}))
r.patch('/materials/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['name', 'category', 'unit', 'reorder_level', 'unit_cost_ngn', 'notes', 'vendor_id', 'reorder_qty'])
  for (const k of ['reorder_level', 'unit_cost_ngn', 'reorder_qty']) if (k in patch) patch[k] = num(patch[k])
  if ('vendor_id' in patch && !patch.vendor_id) patch.vendor_id = null
  res.json(must(await db.from('materials').update(patch).eq('id', req.params.id).select().single()))
}))
r.delete('/materials/:id', wrap(async (req, res) => {
  const { error } = await db.from('materials').delete().eq('id', req.params.id)
  if (error) return bad(res, error.code === '23503' ? 'This material is used by orders or products. Set its stock to 0 instead.' : error.message)
  res.json({ ok: true })
}))
r.post('/materials/:id/adjust', wrap(async (req, res) => {
  const delta = Number(req.body?.delta)
  if (!Number.isFinite(delta) || delta === 0) return bad(res, 'Enter an amount (use a minus sign to remove stock)')
  const { error } = await db.rpc('adjust_material', { p_id: req.params.id, p_delta: delta, p_reason: req.body?.reason || 'Manual adjustment' })
  if (error) return bad(res, error.message.includes('materials_stock_check') ? 'Stock cannot go below zero.' : error.message)
  res.json(must(await db.from('materials').select('*').eq('id', req.params.id).single()))
}))
r.get('/materials/:id/movements', wrap(async (req, res) => {
  res.json(must(await db.from('stock_movements').select('*').eq('material_id', req.params.id).order('created_at', { ascending: false }).limit(100)))
}))

// ---- Tasks (assignment, deadlines, labor cost)
r.get('/tasks', wrap(async (req, res) => {
  const rows = must(await db.from('tasks').select('*, orders(id, order_no, details, products(name), profiles(full_name))').order('due_date', { ascending: true, nullsFirst: false }))
  if (req.staff === 'owner') return res.json(rows)
  // Labour cost is finance information: only the owner sees it. Tailors see only their own tasks.
  const mine = req.staff === 'tailor' ? new Set(await myNames(req)) : null
  res.json(rows.filter((t) => !mine || mine.has(t.assignee)).map(({ labor_cost_ngn, ...t }) => t))
}))
r.patch('/tasks/:id', wrap(async (req, res) => {
  let patch = pick(req.body, ['assignee', 'milestone', 'due_date', 'labor_cost_ngn', 'done', 'title', 'notes'])
  if (req.staff === 'tailor') { // a tailor can tick off their own tasks, nothing more
    const cur = must(await db.from('tasks').select('assignee').eq('id', req.params.id).maybeSingle())
    if (!cur || !(await myNames(req)).includes(cur.assignee)) return bad(res, 'This task is not assigned to you.', 403)
    patch = pick(patch, ['done'])
  }
  if (patch.due_date === '') patch.due_date = null
  const t = must(await db.from('tasks').update(patch).eq('id', req.params.id).select().single())
  // Finishing a task books its labor cost as an expense (once). Reopening it removes that entry.
  if (patch.done === true && Number(t.labor_cost_ngn) > 0) {
    await db.from('transactions').upsert({ type: 'expense', category: 'Labor', amount_ngn: t.labor_cost_ngn, description: `${t.milestone || 'Task'} · ${t.assignee || ''}`.trim(), order_id: t.order_id, reference: `task:${t.id}`, occurred_on: today() }, { onConflict: 'reference', ignoreDuplicates: true })
  }
  if (patch.done === false) await db.from('transactions').delete().eq('reference', `task:${t.id}`)
  res.json(t)
}))
r.delete('/tasks/:id', wrap(async (req, res) => {
  await db.from('transactions').delete().eq('reference', `task:${req.params.id}`)
  must(await db.from('tasks').delete().eq('id', req.params.id)); res.json({ ok: true })
}))

// ---- Finance
const TX_FIELDS = ['type', 'category', 'amount_ngn', 'description', 'occurred_on', 'receipt_url', 'vat_ngn']
function checkTx(row, res) {
  if (!['income', 'expense'].includes(row.type)) return bad(res, 'Choose income or expense')
  if (!(Number(row.amount_ngn) > 0)) return bad(res, 'Enter an amount greater than zero')
  return null
}
r.get('/transactions', wrap(async (req, res) => {
  let q = db.from('transactions').select('*').order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
  if (req.query.from) q = q.gte('occurred_on', req.query.from)
  if (req.query.to) q = q.lte('occurred_on', req.query.to)
  res.json(must(await q))
}))
r.post('/transactions', wrap(async (req, res) => {
  const row = pick(req.body, TX_FIELDS)
  if (checkTx(row, res)) return
  row.amount_ngn = Number(row.amount_ngn); row.occurred_on = row.occurred_on || today()
  res.status(201).json(must(await db.from('transactions').insert(row).select().single()))
}))
r.patch('/transactions/:id', wrap(async (req, res) => {
  const row = pick(req.body, TX_FIELDS)
  if (checkTx(row, res)) return
  row.amount_ngn = Number(row.amount_ngn)
  res.json(must(await db.from('transactions').update(row).eq('id', req.params.id).select().single()))
}))
r.delete('/transactions/:id', wrap(async (req, res) => { must(await db.from('transactions').delete().eq('id', req.params.id)); res.json({ ok: true }) }))
r.get('/finance/summary', wrap(async (req, res) => {
  const from = req.query.from || monthStart(), to = req.query.to || today()
  const rows = must(await db.from('transactions').select('type,category,amount_ngn,occurred_on').gte('occurred_on', from).lte('occurred_on', to))
  const out = { from, to, income: 0, expenses: 0, count: rows.length }
  const cats = {}, daily = {}
  for (const t of rows) {
    const a = Number(t.amount_ngn), inc = t.type === 'income'
    if (inc) out.income += a; else out.expenses += a
    const k = `${t.type}|${t.category || 'Other'}`; cats[k] = (cats[k] || 0) + a
    const d = (daily[t.occurred_on] ??= { date: t.occurred_on, income: 0, expenses: 0 })
    if (inc) d.income += a; else d.expenses += a
  }
  out.net = out.income - out.expenses
  if (process.env.VAT_ENABLED === 'true') { const rate = Number(process.env.VAT_RATE_PERCENT || 7.5); out.vatRate = rate; out.vatIncluded = Math.round((out.income * rate) / (100 + rate)) }
  out.categories = Object.entries(cats).map(([k, total]) => { const [type, category] = k.split('|'); return { type, category, total } }).sort((a, b) => b.total - a.total)
  out.daily = Object.values(daily).sort((a, b) => a.date.localeCompare(b.date))
  res.json(out)
}))

// ---- Inbox: gift cards, bookings, contact messages, clients
r.get('/gift-cards', wrap(async (_req, res) => { res.json(must(await db.from('gift_cards').select('*').order('created_at', { ascending: false }))) }))
r.post('/gift-cards/:id/activate', wrap(async (req, res) => {
  const g = must(await db.from('gift_cards').update({ status: 'active' }).eq('id', req.params.id).select().single())
  await db.from('transactions').upsert({ type: 'income', category: 'Gift card', amount_ngn: g.amount_ngn, description: `Gift card ${g.code} (manual)`, reference: `gift:${g.id}`, occurred_on: today() }, { onConflict: 'reference', ignoreDuplicates: true })
  res.json(g)
}))
r.post('/gift-cards/:id/void', wrap(async (req, res) => {
  res.json(must(await db.from('gift_cards').update({ status: 'void' }).eq('id', req.params.id).select().single()))
}))
r.get('/bookings', wrap(async (_req, res) => { res.json(must(await db.from('bookings').select('*').order('date', { ascending: false }).limit(200))) }))
r.patch('/bookings/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['status', 'date', 'slot', 'notes'])
  if (patch.status && !['booked', 'confirmed', 'completed', 'cancelled'].includes(patch.status)) return bad(res, 'Invalid status')
  const { data, error } = await db.from('bookings').update(patch).eq('id', req.params.id).select().single()
  if (error?.code === '23505') return bad(res, 'That time is already booked.', 409)
  if (error) return bad(res, error.message)
  res.json(data)
}))
r.get('/contact-messages', wrap(async (_req, res) => { res.json(must(await db.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200))) }))

// ---- Clients (full CRM)
r.get('/clients', wrap(async (_req, res) => {
  const { data: profiles, error } = await db.from('profiles').select('*').order('full_name')
  if (error) return bad(res, error.message)
  const { data: authData } = await db.auth.admin.listUsers().catch(() => ({ data: { users: [] } }))
  const emailMap = new Map((authData?.users || []).map((u) => [u.id, u.email]))
  const { data: ords } = await db.from('orders').select('client_id,total_ngn,paid_ngn,status,created_at,archived')
  const agg = {}
  for (const o of ords || []) {
    if (o.status === 'cancelled') continue
    const g = (agg[o.client_id] ||= { orders_count: 0, spent: 0, balance: 0, active: 0, last_order_at: null })
    g.orders_count++; g.spent += Number(o.paid_ngn || 0); g.balance += Math.max(0, Number(o.total_ngn || 0) - Number(o.paid_ngn || 0))
    if (!o.archived && o.status !== 'completed') g.active++
    if (!g.last_order_at || o.created_at > g.last_order_at) g.last_order_at = o.created_at
  }
  const enriched = (profiles || []).filter((p) => p.role !== 'admin' || agg[p.id]).map((p) => ({
    ...p,
    email: p.email || (String(emailMap.get(p.id) || '').endsWith('@clients.ellas.local') ? '' : emailMap.get(p.id)) || '',
    ...(agg[p.id] || { orders_count: 0, spent: 0, balance: 0, active: 0, last_order_at: null }),
  }))
  res.json(enriched)
}))

r.get('/clients/:id', wrap(async (req, res) => {
  const id = req.params.id
  const [profileRes, ordersRes, measurementsRes, fittingsRes] = await Promise.all([
    db.from('profiles').select('*').eq('id', id).maybeSingle(),
    db.from('orders').select('*, products(name), fitting_media(*)').eq('client_id', id).order('created_at', { ascending: false }),
    db.from('measurement_profiles').select('*').eq('client_id', id).order('created_at', { ascending: false }),
    db.from('bookings').select('*').eq('user_id', id).order('date', { ascending: false }),
  ])
  let userEmail = profileRes.data?.email || ''
  if (!userEmail) {
    const { data: u } = await db.auth.admin.getUserById(id).catch(() => ({ data: null }))
    if (u?.user?.email) userEmail = u.user.email
  }
  const orderIds = (ordersRes.data || []).map((o) => o.id)
  let mediaRows = []
  if (orderIds.length) {
    const mRes = await db.from('fitting_media').select('*').in('order_id', orderIds).order('created_at', { ascending: false })
    mediaRows = mRes.data || []
  }
  res.json({
    ...(profileRes.data || {}),
    email: userEmail,
    orders: ordersRes.data || [],
    measurements: measurementsRes.data || [],
    fittings: fittingsRes.data || [],
    media: mediaRows,
  })
}))

r.patch('/clients/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['full_name', 'phone', 'notes', 'gender', 'birthday', 'address', 'tags'])
  if (patch.birthday === '') patch.birthday = null
  res.json(must(await db.from('profiles').update(patch).eq('id', req.params.id).select().single()))
}))

r.delete('/clients/:id', wrap(async (req, res) => {
  // Soft-delete: clear PII but keep order records intact
  must(await db.from('profiles').update({ full_name: 'Deleted client', phone: null, notes: null }).eq('id', req.params.id))
  res.json({ ok: true })
}))

r.post('/clients/:id/measurements', wrap(async (req, res) => {
  const { name, values, photos, note } = req.body || {}
  if (!name) return bad(res, 'Provide a profile name')
  res.status(201).json(must(await db.from('measurement_profiles').insert({ client_id: req.params.id, name, values: values || {}, photos: photos || [], note: note || null, taken_by: req.profile?.full_name || null }).select().single()))
}))

r.patch('/measurements/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['name', 'values', 'photos', 'note', 'verified'])
  if ('verified' in patch) patch.verified = patch.verified === true
  res.json(must(await db.from('measurement_profiles').update(patch).eq('id', req.params.id).select().single()))
}))

r.delete('/measurements/:id', wrap(async (req, res) => {
  must(await db.from('measurement_profiles').delete().eq('id', req.params.id))
  res.json({ ok: true })
}))

// ---- SMS / WhatsApp
r.get('/messages', wrap(async (_req, res) => { res.json(must(await db.from('message_log').select('*').order('created_at', { ascending: false }).limit(50))) }))
r.post('/messages', wrap(async (req, res) => {
  const { channel, to, body, template, params } = req.body || {}
  const phone = normalizePhone(to)
  if (!phone) return bad(res, 'Enter a valid phone number')
  if (channel === 'sms' && !body?.trim()) return bad(res, 'Write a message')
  if (channel === 'whatsapp' && !template?.trim()) return bad(res, 'Enter the approved WhatsApp template name')
  if (!['sms', 'whatsapp'].includes(channel)) return bad(res, 'Choose SMS or WhatsApp')
  let status = 'sent', error = null
  try {
    if (channel === 'sms') await sendSms(phone, body)
    else await sendWhatsApp(phone, { template: template.trim(), params: params || [] })
  } catch (e) { status = 'failed'; error = e.message }
  const row = must(await db.from('message_log').insert({ channel, to_addr: phone, body: body || `template: ${template} ${JSON.stringify(params || [])}`, status, error, sent_by: req.user.id }).select().single())
  return status === 'sent' ? res.json(row) : bad(res, error, 502)
}))

export default r
