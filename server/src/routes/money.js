import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { getSetting } from '../lib/settings.js'
import { itemsOf, orderCode } from '../lib/invoice.js'
import { COST_CATEGORIES, costOrder, rollup } from '../lib/costingCore.js'
import { buildTaxReport } from '../lib/taxCore.js'
import { OPEN_STATUSES, planReorders, poCode, poTotals, suggestQty } from '../lib/purchasingCore.js'

// Mounted at /api/admin (behind the gate; who may call what is in lib/rules.js).
const r = Router()
const TZ = 'Africa/Lagos'
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const vatCfg = () => ({ enabled: process.env.VAT_ENABLED === 'true', rate: Number(process.env.VAT_RATE_PERCENT || 7.5) })
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))
const migrationHint = (e, what) => (/does not exist|schema cache|column/i.test(e?.message || '') ? `Run server/supabase/migration_v6.sql in Supabase first (${what}).` : e?.message)
const by = (req) => (req.profile.id === '00000000-0000-0000-0000-000000000001' ? null : req.profile.id)

/* ===================== PRODUCTION COSTING ===================== */
const ORDER_COLS = 'id,order_no,status,stage,total_ngn,paid_ngn,created_at,delivered_on,archived,items,details,client_id,profiles(full_name),products(name)'

r.get('/costing', wrap(async (req, res) => {
  const cfg = await getSetting('costing'), vat = vatCfg(), target = Number(cfg.target_margin) || 35
  let q = db.from('orders').select(ORDER_COLS).neq('status', 'cancelled').order('created_at', { ascending: false }).limit(1500)
  if (isDate(req.query.from)) q = q.gte('created_at', `${req.query.from}T00:00:00Z`)
  if (isDate(req.query.to)) q = q.lte('created_at', `${req.query.to}T23:59:59Z`)
  const [orders, costs] = await Promise.all([q, db.from('transactions').select('order_id,category,amount_ngn').eq('type', 'expense').not('order_id', 'is', null).limit(20000)])
  const byOrder = {}
  for (const c of must(costs)) (byOrder[c.order_id] ||= []).push(c)
  const rows = must(orders).map((o) => ({
    id: o.id, code: orderCode(o), client: o.profiles?.full_name || 'Customer', piece: itemsOf(o)[0]?.name || o.products?.name || 'Order',
    stage: o.stage, status: o.status, created_at: o.created_at, delivered_on: o.delivered_on,
    ...costOrder({ order: o, costs: byOrder[o.id] || [], vat, targetMargin: target }),
  }))
  res.json({ rows, summary: rollup(rows), targetMargin: target, vatEnabled: vat.enabled, categories: COST_CATEGORIES })
}))

r.get('/orders/:id/costs', wrap(async (req, res) => {
  const o = must(await db.from('orders').select(ORDER_COLS).eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const cfg = await getSetting('costing'), vat = vatCfg(), target = Number(cfg.target_margin) || 35
  const rows = must(await db.from('transactions').select('id,category,description,amount_ngn,occurred_on,receipt_url,reference').eq('type', 'expense').eq('order_id', o.id).order('occurred_on', { ascending: false }))
  res.json({ rows, summary: costOrder({ order: o, costs: rows, vat, targetMargin: target }), categories: COST_CATEGORIES })
}))

// Add a cost to an order by hand (outsourced embroidery, packaging, delivery…). It is a normal ledger expense tied to the order.
r.post('/orders/:id/costs', wrap(async (req, res) => {
  const { category, description, amount_ngn, occurred_on, receipt_url, vat_ngn } = req.body || {}
  if (!COST_CATEGORIES.includes(category)) return bad(res, 'Choose a cost type')
  if (!(num(amount_ngn) > 0)) return bad(res, 'Enter an amount greater than zero')
  const o = must(await db.from('orders').select('id').eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const row = must(await db.from('transactions').insert({ type: 'expense', category, amount_ngn: num(amount_ngn), description: String(description || '').slice(0, 200) || null, order_id: o.id, occurred_on: isDate(occurred_on) ? occurred_on : todayStr(), receipt_url: receipt_url || null, vat_ngn: num(vat_ngn) }).select().single())
  res.status(201).json(row)
}))

/* ===================== TAX & VAT REPORT ===================== */
r.get('/tax-report', wrap(async (req, res) => {
  const today = todayStr(), from = isDate(req.query.from) ? req.query.from : `${today.slice(0, 7)}-01`, to = isDate(req.query.to) ? req.query.to : today
  if (from > to) return bad(res, 'The start date is after the end date')
  if (Date.parse(to) - Date.parse(from) > 800 * 864e5) return bad(res, 'Choose a period of two years or less')
  const cfg = await getSetting('tax')
  const { data, error } = await db.from('transactions').select('id,type,category,amount_ngn,occurred_on,description,receipt_url,vat_ngn,reference').gte('occurred_on', from).lte('occurred_on', to).limit(20000)
  if (error) return bad(res, migrationHint(error, 'receipts and VAT'))
  const business = await getSetting('business')
  res.json({ ...buildTaxReport({ transactions: data || [], from, to, vat: vatCfg(), exemptIncome: cfg.exempt_income, receiptThreshold: Number(cfg.receipt_threshold) || 5000 }), business: { name: business.name, tax_id: business.tax_id } })
}))

/* ===================== VENDORS ===================== */
const VENDOR_FIELDS = ['name', 'contact_name', 'phone', 'email', 'address', 'category', 'notes', 'active']

r.get('/vendors', wrap(async (_req, res) => {
  const [v, p, it, m] = await Promise.all([
    db.from('vendors').select('*').order('name'), db.from('purchase_orders').select('id,vendor_id,status,paid_ngn,created_at').neq('status', 'cancelled'),
    db.from('purchase_order_items').select('po_id,qty,unit_cost_ngn,received_qty'), db.from('materials').select('id,vendor_id'),
  ])
  if (v.error) return res.status(400).json({ error: migrationHint(v.error, 'vendors') })
  const items = {}
  for (const i of it.data || []) (items[i.po_id] ||= []).push(i)
  const stats = {}
  for (const po of p.data || []) {
    const s = (stats[po.vendor_id] ||= { po_count: 0, spend: 0, owed: 0, last_order: null })
    const t = poTotals(items[po.id] || [], po.paid_ngn)
    s.po_count++; s.spend += t.paid; s.owed += t.owed
    if (!s.last_order || po.created_at > s.last_order) s.last_order = po.created_at
  }
  const list = (v.data || []).map((x) => ({ ...x, ...(stats[x.id] || { po_count: 0, spend: 0, owed: 0, last_order: null }), materials: (m.data || []).filter((y) => y.vendor_id === x.id).length }))
  res.json({ vendors: list, totals: { owed: list.reduce((s, x) => s + x.owed, 0), spend: list.reduce((s, x) => s + x.spend, 0) } })
}))
r.post('/vendors', wrap(async (req, res) => {
  const row = pick(req.body, VENDOR_FIELDS)
  if (!row.name?.trim()) return bad(res, 'Enter the supplier’s name')
  res.status(201).json(must(await db.from('vendors').insert(row).select().single()))
}))
r.patch('/vendors/:id', wrap(async (req, res) => { res.json(must(await db.from('vendors').update(pick(req.body, VENDOR_FIELDS)).eq('id', req.params.id).select().single())) }))
r.delete('/vendors/:id', wrap(async (req, res) => {
  const { count } = await db.from('purchase_orders').select('id', { count: 'exact', head: true }).eq('vendor_id', req.params.id)
  if (count) return bad(res, 'This supplier has purchase orders. Mark them inactive instead.')
  must(await db.from('vendors').delete().eq('id', req.params.id)); res.json({ ok: true })
}))

/* ===================== PURCHASE ORDERS ===================== */
const cleanItems = async (items) => {
  const rows = (Array.isArray(items) ? items : []).filter((i) => String(i?.description || '').trim() && num(i.qty) > 0).slice(0, 60)
  const ids = [...new Set(rows.map((i) => i.material_id).filter(Boolean))]
  const { data: mats } = ids.length ? await db.from('materials').select('id,unit,unit_cost_ngn').in('id', ids) : { data: [] }
  const m = Object.fromEntries((mats || []).map((x) => [x.id, x]))
  return rows.map((i) => ({ material_id: i.material_id || null, description: String(i.description).trim().slice(0, 160), unit: i.unit || m[i.material_id]?.unit || null, qty: num(i.qty), unit_cost_ngn: i.unit_cost_ngn === '' || i.unit_cost_ngn == null ? num(m[i.material_id]?.unit_cost_ngn) : num(i.unit_cost_ngn) }))
}
async function loadPO(id) {
  const po = must(await db.from('purchase_orders').select('*, vendors(id,name,contact_name,phone,email)').eq('id', id).maybeSingle())
  if (!po) return null
  const [items, pays] = await Promise.all([db.from('purchase_order_items').select('*').eq('po_id', id).order('description'), db.from('po_payments').select('*').eq('po_id', id).order('created_at', { ascending: false })])
  return { ...po, code: poCode(po), items: items.data || [], payments: pays.data || [], totals: poTotals(items.data || [], po.paid_ngn) }
}

r.get('/purchase-orders', wrap(async (req, res) => {
  let q = db.from('purchase_orders').select('*, vendors(id,name,phone)').order('created_at', { ascending: false }).limit(300)
  if (req.query.status === 'open') q = q.in('status', OPEN_STATUSES); else if (req.query.status) q = q.eq('status', req.query.status)
  const { data, error } = await q
  if (error) return bad(res, migrationHint(error, 'purchase orders'))
  const ids = (data || []).map((p) => p.id)
  const { data: items } = ids.length ? await db.from('purchase_order_items').select('po_id,material_id,description,qty,unit_cost_ngn,received_qty').in('po_id', ids) : { data: [] }
  res.json((data || []).map((p) => { const its = (items || []).filter((i) => i.po_id === p.id); return { ...p, code: poCode(p), item_count: its.length, preview: its.slice(0, 3).map((i) => i.description), pending_materials: its.filter((i) => i.material_id && Number(i.received_qty) < Number(i.qty)).map((i) => i.material_id), totals: poTotals(its, p.paid_ngn) } }))
}))
r.get('/purchase-orders/:id', wrap(async (req, res) => { const po = await loadPO(req.params.id); if (!po) return bad(res, 'Purchase order not found', 404); res.json(po) }))

r.post('/purchase-orders', wrap(async (req, res) => {
  const b = req.body || {}, items = await cleanItems(b.items)
  if (!items.length) return bad(res, 'Add at least one item')
  const po = must(await db.from('purchase_orders').insert({ vendor_id: b.vendor_id || null, expected_on: isDate(b.expected_on) ? b.expected_on : null, notes: b.notes || null, created_by: by(req) }).select().single())
  must(await db.from('purchase_order_items').insert(items.map((i) => ({ ...i, po_id: po.id }))))
  res.status(201).json(await loadPO(po.id))
}))

r.patch('/purchase-orders/:id', wrap(async (req, res) => {
  const po = must(await db.from('purchase_orders').select('*').eq('id', req.params.id).maybeSingle())
  if (!po) return bad(res, 'Purchase order not found', 404)
  const b = req.body || {}, patch = {}
  if ('vendor_id' in b) patch.vendor_id = b.vendor_id || null
  if ('expected_on' in b) patch.expected_on = isDate(b.expected_on) ? b.expected_on : null
  if ('notes' in b) patch.notes = b.notes || null
  if (b.status) {
    if (!['draft', 'sent', 'cancelled'].includes(b.status)) return bad(res, 'Use the Receive button for goods that arrived.')
    if (po.status === 'received') return bad(res, 'This order is already complete.')
    if (b.status === 'cancelled') {
      const { data: got } = await db.from('purchase_order_items').select('id').eq('po_id', po.id).gt('received_qty', 0).limit(1)
      if (got?.length) return bad(res, 'Some goods were already received, so it cannot be cancelled.')
    }
    patch.status = b.status
    if (b.status === 'sent' && !po.ordered_on) patch.ordered_on = todayStr()
  }
  if (Array.isArray(b.items)) {
    const { data: got } = await db.from('purchase_order_items').select('id').eq('po_id', po.id).gt('received_qty', 0).limit(1)
    if (got?.length) return bad(res, 'Items cannot be changed after goods have been received.')
    const items = await cleanItems(b.items)
    if (!items.length) return bad(res, 'Add at least one item')
    must(await db.from('purchase_order_items').delete().eq('po_id', po.id))
    must(await db.from('purchase_order_items').insert(items.map((i) => ({ ...i, po_id: po.id }))))
  }
  if (Object.keys(patch).length) must(await db.from('purchase_orders').update(patch).eq('id', po.id))
  res.json(await loadPO(po.id))
}))

// Goods arrived (all or part). Adds stock and keeps a weighted-average cost: one database transaction.
r.post('/purchase-orders/:id/receive', wrap(async (req, res) => {
  const lines = (Array.isArray(req.body?.lines) ? req.body.lines : []).map((l) => ({ item_id: l.item_id, qty: num(l.qty) })).filter((l) => l.item_id && l.qty > 0)
  if (!lines.length) return bad(res, 'Enter how much arrived')
  const { error } = await db.rpc('receive_po', { p_po: req.params.id, p_lines: lines, p_by: by(req) })
  if (error) return bad(res, migrationHint(error, 'receiving stock'))
  res.json(await loadPO(req.params.id))
}))

// A payment to the supplier (owner only). Deliberately NOT posted to the ledger: material cost reaches the ledger when fabric is used on an order.
r.post('/purchase-orders/:id/pay', wrap(async (req, res) => {
  const { amount, method, note, receipt_url } = req.body || {}
  const { error } = await db.rpc('pay_po', { p_po: req.params.id, p_amount: num(amount), p_method: ['cash', 'transfer', 'pos', 'other'].includes(method) ? method : 'transfer', p_note: note || null, p_receipt: receipt_url || null, p_by: by(req) })
  if (error) return bad(res, migrationHint(error, 'supplier payments'))
  res.json(await loadPO(req.params.id))
}))

r.delete('/purchase-orders/:id', wrap(async (req, res) => {
  const po = must(await db.from('purchase_orders').select('status,paid_ngn').eq('id', req.params.id).maybeSingle())
  if (!po) return bad(res, 'Not found', 404)
  if (po.status !== 'draft' || Number(po.paid_ngn) > 0) return bad(res, 'Only an unpaid draft can be deleted. Cancel it instead.')
  must(await db.from('purchase_orders').delete().eq('id', req.params.id)); res.json({ ok: true })
}))

// "Reorder" button: turns low stock into draft purchase orders (one per supplier), skipping anything already on order.
// With material_ids it reorders exactly those (even if not low). An existing draft for the same supplier is added to, not duplicated.
r.post('/purchasing/reorder', wrap(async (req, res) => {
  const want = Array.isArray(req.body?.material_ids) ? new Set(req.body.material_ids) : null
  const [mats, open] = await Promise.all([db.from('materials').select('*'), db.from('purchase_orders').select('id,vendor_id,status').in('status', OPEN_STATUSES)])
  if (mats.error) return bad(res, migrationHint(mats.error, 'vendors'))
  const openIds = (open.data || []).map((p) => p.id)
  const { data: openItems } = openIds.length ? await db.from('purchase_order_items').select('po_id,material_id,qty,received_qty').in('po_id', openIds) : { data: [] }
  const pool = want ? (mats.data || []).filter((m) => want.has(m.id)).map((m) => ({ ...m, stock: -1e9 })) : (mats.data || []) // force "low" for explicitly chosen items
  const plan = planReorders({ materials: pool, openItems: openItems || [] }).map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, qty: want ? suggestQty((mats.data || []).find((m) => m.id === i.material_id)) : i.qty })) }))
  if (!plan.length) return res.json({ created: 0, added: 0, pos: [], message: 'Everything low is already on order.' })
  const drafts = (open.data || []).filter((p) => p.status === 'draft'), touched = []
  let created = 0, added = 0
  for (const g of plan) {
    let po = drafts.find((d) => (d.vendor_id || null) === g.vendor_id)
    if (!po) { po = must(await db.from('purchase_orders').insert({ vendor_id: g.vendor_id, created_by: by(req) }).select().single()); created++; drafts.push(po) }
    const { data: have } = await db.from('purchase_order_items').select('material_id').eq('po_id', po.id)
    const haveIds = new Set((have || []).map((x) => x.material_id))
    const fresh = g.items.filter((i) => !haveIds.has(i.material_id))
    if (fresh.length) must(await db.from('purchase_order_items').insert(fresh.map((i) => ({ ...i, po_id: po.id }))))
    added += fresh.length; touched.push(po.id)
  }
  res.status(201).json({ created, added, pos: touched })
}))

export default r
