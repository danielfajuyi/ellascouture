import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAdmin } from '../middleware/auth.js'
import { sendSms, sendWhatsApp, normalizePhone } from '../lib/messaging.js'
import { notifyPhone } from '../lib/notify.js'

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
r.get('/orders', wrap(async (_req, res) => {
  const withMedia = await db.from('orders').select('*, profiles(full_name, phone), products(name), fitting_media(*)').order('created_at', { ascending: false })
  if (!withMedia.error) return res.json(withMedia.data || [])
  const fallback = await db.from('orders').select('*, profiles(full_name, phone), products(name)').order('created_at', { ascending: false })
  res.json(must(fallback))
}))
r.patch('/orders/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['stage', 'status', 'due_date', 'assigned_to', 'total_ngn'])
  if (patch.due_date === '') patch.due_date = null
  if (patch.total_ngn !== undefined) patch.total_ngn = Number(patch.total_ngn) > 0 ? Number(patch.total_ngn) : null
  if (patch.total_ngn && !patch.status) {
    const cur = must(await db.from('orders').select('status').eq('id', req.params.id).maybeSingle())
    if (cur?.status === 'requested') patch.status = 'quoted' // pricing a request = sending a quote
  }
  const before = req.body?.notify ? must(await db.from('orders').select('stage, products(name), profiles(full_name, phone)').eq('id', req.params.id).maybeSingle()) : null
  const updated = must(await db.from('orders').update(patch).eq('id', req.params.id).select().single())
  let notified = null
  if (before && patch.stage && patch.stage !== before.stage && before.profiles?.phone) {
    const name = before.profiles.full_name || 'there', piece = before.products?.name || 'outfit'
    notified = await notifyPhone(before.profiles.phone, {
      text: `Hello ${name}, your ${piece} is now at the "${patch.stage}" stage. Ella’s Couture`,
      template: process.env.WHATSAPP_STAGE_TEMPLATE, params: [name, piece, patch.stage],
    })
  }
  res.json({ ...updated, notified })
}))
// Confirm: deduct materials atomically. If none are given, a product's bill of materials is used.
r.post('/orders/:id/confirm', wrap(async (req, res) => {
  let items = (Array.isArray(req.body?.materials) ? req.body.materials : []).filter((m) => m.material_id && Number(m.qty) > 0)
  if (!items.length) {
    const o = must(await db.from('orders').select('product_id').eq('id', req.params.id).maybeSingle())
    if (o?.product_id) items = must(await db.from('product_materials').select('material_id,qty').eq('product_id', o.product_id))
  }
  const { error } = await db.rpc('confirm_order', { p_order: req.params.id, p_items: items })
  if (error) return bad(res, error.message.includes('materials_stock_check') ? 'Not enough stock for one of the materials.' : error.message)
  res.json({ ok: true, deducted: items.length })
}))
r.post('/orders/:id/media', wrap(async (req, res) => {
  const { url, kind, caption } = req.body || {}
  if (!url) return bad(res, 'Missing file')
  res.status(201).json(must(await db.from('fitting_media').insert({ order_id: req.params.id, url, kind: kind === 'video' ? 'video' : 'image', caption }).select().single()))
}))
r.delete('/media/:id', wrap(async (req, res) => { must(await db.from('fitting_media').delete().eq('id', req.params.id)); res.json({ ok: true }) }))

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
r.get('/materials', wrap(async (_req, res) => { res.json(must(await db.from('materials').select('*').order('name'))) }))
r.post('/materials', wrap(async (req, res) => {
  const row = pick(req.body, ['name', 'category', 'unit', 'stock', 'reorder_level', 'unit_cost_ngn', 'notes'])
  if (!row.name?.trim()) return bad(res, 'Enter a material name')
  for (const k of ['stock', 'reorder_level', 'unit_cost_ngn']) row[k] = num(row[k])
  const m = must(await db.from('materials').insert(row).select().single())
  if (Number(m.stock) > 0) await db.from('stock_movements').insert({ material_id: m.id, delta: m.stock, reason: 'Opening stock' })
  res.status(201).json(m)
}))
r.patch('/materials/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['name', 'category', 'unit', 'reorder_level', 'unit_cost_ngn', 'notes'])
  for (const k of ['reorder_level', 'unit_cost_ngn']) if (k in patch) patch[k] = num(patch[k])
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
r.get('/tasks', wrap(async (_req, res) => {
  res.json(must(await db.from('tasks').select('*, orders(id, details, products(name), profiles(full_name))').order('due_date', { ascending: true, nullsFirst: false })))
}))
r.post('/tasks', wrap(async (req, res) => {
  const row = pick(req.body, ['order_id', 'assignee', 'milestone', 'due_date', 'labor_cost_ngn'])
  if (!row.due_date) row.due_date = null
  row.labor_cost_ngn = num(row.labor_cost_ngn)
  res.status(201).json(must(await db.from('tasks').insert(row).select().single()))
}))
r.patch('/tasks/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['assignee', 'milestone', 'due_date', 'labor_cost_ngn', 'done'])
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
const TX_FIELDS = ['type', 'category', 'amount_ngn', 'description', 'occurred_on']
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
  const status = req.body?.status
  if (!['booked', 'confirmed', 'completed', 'cancelled'].includes(status)) return bad(res, 'Invalid status')
  res.json(must(await db.from('bookings').update({ status }).eq('id', req.params.id).select().single()))
}))
r.get('/contact-messages', wrap(async (_req, res) => { res.json(must(await db.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200))) }))

// ---- Clients (full CRM)
r.get('/clients', wrap(async (_req, res) => {
  const { data: profiles, error } = await db.from('profiles').select('*').order('full_name')
  if (error) return bad(res, error.message)
  const { data: authData } = await db.auth.admin.listUsers().catch(() => ({ data: { users: [] } }))
  const emailMap = new Map((authData?.users || []).map((u) => [u.id, u.email]))
  const enriched = (profiles || []).map((p) => ({
    ...p,
    email: p.email || emailMap.get(p.id) || '',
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
  const patch = pick(req.body, ['full_name', 'phone', 'notes'])
  res.json(must(await db.from('profiles').update(patch).eq('id', req.params.id).select().single()))
}))

r.delete('/clients/:id', wrap(async (req, res) => {
  // Soft-delete: clear PII but keep order records intact
  must(await db.from('profiles').update({ full_name: 'Deleted client', phone: null, notes: null }).eq('id', req.params.id))
  res.json({ ok: true })
}))

r.post('/clients/:id/measurements', wrap(async (req, res) => {
  const { name, values } = req.body || {}
  if (!name) return bad(res, 'Provide a profile name')
  res.status(201).json(must(await db.from('measurement_profiles').insert({ client_id: req.params.id, name, values: values || {} }).select().single()))
}))

r.patch('/measurements/:id', wrap(async (req, res) => {
  const { name, values } = req.body || {}
  res.json(must(await db.from('measurement_profiles').update({ name, values }).eq('id', req.params.id).select().single()))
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
