import { Router } from 'express'
import crypto from 'node:crypto'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAdmin } from '../middleware/auth.js'
import { getSetting, putSetting, SETTING_KEYS, DEFAULTS } from '../lib/settings.js'
import { addEvent, tell } from '../lib/inbox.js'
import { buildInvoice, orderCode, cleanItems } from '../lib/invoice.js'
import { can } from '../lib/permissions.js'
import { normalizePhone } from '../lib/messaging.js'
import { assertOrderAccess, myNames, redactOrder, TAILOR_EVENT_KINDS } from '../lib/scope.js'
import { buildFollowups } from './followups.js'
import { backupStatus } from '../lib/exportCore.js'
import { cleanConfig as cleanEstimator } from '../lib/estimatorCore.js'
import { cleanConfig as cleanTimeline } from '../lib/timelineCore.js'
import { cleanPolicy } from '../lib/policyCore.js'

const r = Router()
r.use(requireAdmin)

/* ---------- date helpers (the studio runs on Lagos time) ---------- */
const TZ = 'Africa/Lagos'
const dstr = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)
const todayStr = () => dstr(new Date())
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const weekStart = (s) => addDays(s, -((new Date(`${s}T12:00:00Z`).getUTCDay() + 6) % 7))
const monthStart = (s) => `${s.slice(0, 8)}01`
const addMonths = (s, n) => { const d = new Date(`${monthStart(s)}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10) }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0)
const CLOSED = ['completed', 'cancelled']
const isActive = (o) => !o.archived && !CLOSED.includes(o.status)

function periodRange(p) {
  const t = todayStr()
  switch (p) {
    case 'today': return [t, t]
    case 'week': return [weekStart(t), t]
    case '7d': return [addDays(t, -6), t]
    case '30d': return [addDays(t, -29), t]
    case 'year': return [`${t.slice(0, 4)}-01-01`, t]
    case 'all': return ['2000-01-01', t]
    default: return [monthStart(t), t]
  }
}

function trendOf(tx, months = 6) {
  const t = todayStr(), out = []
  for (let i = months - 1; i >= 0; i--) { const s = addMonths(t, -i); out.push({ key: s.slice(0, 7), label: MONTHS[Number(s.slice(5, 7)) - 1], income: 0, expenses: 0 }) }
  const idx = Object.fromEntries(out.map((m, i) => [m.key, i]))
  for (const x of tx) { const k = String(x.occurred_on).slice(0, 7); if (k in idx) out[idx[k]][x.type === 'income' ? 'income' : 'expenses'] += Number(x.amount_ngn) }
  return out
}

const daysUntil = (b) => { // days until the next birthday (0 = today)
  const t = todayStr(), [, m, d] = String(b).split('-').map(Number), y = Number(t.slice(0, 4))
  const next = (yr) => new Date(Date.UTC(yr, m - 1, d, 12)); const now = new Date(`${t}T12:00:00Z`)
  let n = next(y); if (n < now) n = next(y + 1)
  return Math.round((n - now) / 864e5)
}

const ORDER_COLS = 'id,order_no,status,type,stage,total_ngn,paid_ngn,due_date,created_at,archived,priority,assigned_to,items,details,profiles(full_name,phone),products(name)'

/* ---------- setup check: tells the UI whether migration_v4.sql has been run ---------- */
r.get('/setup-check', wrap(async (_req, res) => {
  const probes = { orders: ['orders', 'order_no,items,share_token'], settings: ['settings', 'key'], team: ['team_members', 'id'], timeline: ['order_events', 'id'], notifications: ['notifications', 'id'], customers: ['profiles', 'birthday,tags'], roles: ['profiles', 'staff_role'], audit: ['audit_log', 'id'], twostep: ['admin_mfa', 'user_id'], followups: ['followup_log', 'id'], receipts: ['transactions', 'receipt_url,vat_ngn'], purchasing: ['vendors', 'id'], reviews: ['reviews', 'id'], invoiceopts: ['orders', 'inv_currency,inv_lang'], agreements: ['agreements', 'id'], quotes: ['quote_requests', 'id'], eventdates: ['orders', 'event_date,requires_contract'] }
  const missing = []
  for (const [k, [t, c]] of Object.entries(probes)) { const { error } = await db.from(t).select(c).limit(1); if (error) missing.push(k) }
  res.json({ ok: missing.length === 0, missing })
}))


// What a tailor sees: their own work only. No money.
async function tailorDashboard(req) {
  const names = await myNames(req), today = todayStr(), in7 = addDays(today, 6)
  const [o, t] = await Promise.all([
    names.length ? db.from('orders').select(ORDER_COLS).in('assigned_to', names).limit(500) : { data: [] },
    db.from('tasks').select('id,title,milestone,assignee,due_date,done,orders(order_no,id)').eq('done', false).in('assignee', names.length ? names : ['\u0000']).order('due_date', { nullsFirst: false }),
  ])
  const orders = (o.data || []).map(redactOrder), active = orders.filter(isActive)
  const pipeline = {}
  for (const x of active) pipeline[x.stage] = (pipeline[x.stage] || 0) + 1
  return {
    lite: true, today, assigned: active.length,
    dueThisWeek: active.filter((x) => x.due_date && x.due_date >= today && x.due_date <= in7).length,
    overdue: active.filter((x) => x.due_date && x.due_date < today).length,
    ready: active.filter((x) => x.stage === 'Ready').length,
    work: active.sort((a, b) => String(a.due_date || '9').localeCompare(String(b.due_date || '9'))).slice(0, 8),
    tasks: t.data || [], pipeline,
  }
}

/* ---------- dashboard ---------- */
r.get('/dashboard', wrap(async (req, res) => {
  if (req.staff === 'tailor') return res.json(await tailorDashboard(req))
  const period = String(req.query.period || 'month'), [from, to] = periodRange(period)
  const today = todayStr(), in7 = addDays(today, 6), in14 = addDays(today, 14)
  const trendFrom = addMonths(today, -5)
  const [ordersQ, txQ, matsQ, bookQ, bdayQ, prodQ, teamQ, cliQ, setQ] = await Promise.all([
    db.from('orders').select(ORDER_COLS).order('created_at', { ascending: false }).limit(2000),
    db.from('transactions').select('type,category,amount_ngn,occurred_on').gte('occurred_on', from < trendFrom ? from : trendFrom).lte('occurred_on', to > today ? to : today),
    db.from('materials').select('id,name,unit,stock,reorder_level'),
    db.from('bookings').select('*').gte('date', today).lte('date', in7).neq('status', 'cancelled').order('date').order('slot'),
    db.from('profiles').select('id,full_name,phone,birthday').not('birthday', 'is', null),
    db.from('products').select('id', { count: 'exact', head: true }),
    db.from('team_members').select('id', { count: 'exact', head: true }),
    db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'client'),
    db.from('settings').select('key'),
  ])
  const orders = must(ordersQ), tx = must(txQ), mats = matsQ.data || [], books = must(bookQ)
  const inRange = tx.filter((x) => x.occurred_on >= from && x.occurred_on <= to)
  const income = sum(inRange.filter((x) => x.type === 'income'), (x) => Number(x.amount_ngn))
  const expenses = sum(inRange.filter((x) => x.type === 'expense'), (x) => Number(x.amount_ngn))
  const live = orders.filter((o) => o.status !== 'cancelled')
  const active = orders.filter(isActive)
  const daily = {}
  for (const x of inRange) if (x.type === 'income') daily[x.occurred_on] = (daily[x.occurred_on] || 0) + Number(x.amount_ngn)
  const pipeline = {}
  for (const o of active) pipeline[o.stage] = (pipeline[o.stage] || 0) + 1
  const low = mats.filter((m) => Number(m.stock) <= Number(m.reorder_level))
  const savedKeys = new Set((setQ.data || []).map((s) => s.key))
  const out = {
    period, from, to, today,
    income, expenses, net: income - expenses,
    outstanding: sum(live, (o) => Math.max(0, Number(o.total_ngn || 0) - Number(o.paid_ngn || 0))),
    active: active.length,
    requests: orders.filter((o) => o.status === 'requested').length,
    awaitingPayment: orders.filter((o) => ['quoted', 'pending_payment', 'deposit_paid'].includes(o.status)).length,
    dueThisWeek: active.filter((o) => o.due_date && o.due_date >= today && o.due_date <= in7).length,
    overdue: active.filter((o) => o.due_date && o.due_date < today).length,
    lowStock: low.length, lowStockItems: low.slice(0, 5),
    bookingsToday: books.filter((b) => b.date === today), bookingsWeek: books,
    dueSoon: active.filter((o) => o.due_date && o.due_date <= in14).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 6),
    recent: orders.slice(0, 6),
    trend: trendOf(tx), sparkline: Object.entries(daily).sort().map(([date, v]) => ({ date, v })),
    pipeline,
    birthdays: (bdayQ.data || []).map((p) => ({ ...p, in_days: daysUntil(p.birthday) })).filter((p) => p.in_days <= 30).sort((a, b) => a.in_days - b.in_days).slice(0, 5),
    setup: {
      business: savedKeys.has('business'), invoice: savedKeys.has('invoice'),
      product: (prodQ.count || 0) > 0, team: (teamQ.count || 0) > 0, customer: (cliQ.count || 0) > 0, order: orders.length > 0,
    },
  }
  if (req.staff !== 'owner') { // the front desk collects money but does not see the studio's income, costs or profit
    for (const k of ['income', 'expenses', 'net']) out[k] = null
    out.trend = []; out.sparkline = []; out.finance_hidden = true
  }
  res.json(out)
}))

/* ---------- analytics (revenue statistics) ---------- */
r.get('/analytics', wrap(async (_req, res) => {
  const today = todayStr(), ws = weekStart(today), ms = monthStart(today), lms = addMonths(today, -1)
  const [ordersQ, txQ, payQ] = await Promise.all([
    db.from('orders').select('id,order_no,type,status,total_ngn,paid_ngn,client_id,created_at,profiles(full_name)').limit(5000),
    db.from('transactions').select('type,category,amount_ngn,occurred_on').limit(10000),
    db.from('payments').select('amount_ngn,method,kind').eq('status', 'success').limit(5000),
  ])
  const orders = must(ordersQ).filter((o) => o.status !== 'cancelled'), tx = must(txQ), pays = must(payQ)
  const inc = tx.filter((x) => x.type === 'income')
  const incBetween = (a, b) => sum(inc.filter((x) => x.occurred_on >= a && x.occurred_on <= b), (x) => Number(x.amount_ngn))
  const billed = sum(orders, (o) => Number(o.total_ngn || 0)), collected = sum(orders, (o) => Number(o.paid_ngn || 0))
  const byClient = {}
  for (const o of orders) { const k = o.client_id; (byClient[k] ??= { id: k, name: o.profiles?.full_name || 'Customer', billed: 0, paid: 0, orders: 0 }); byClient[k].billed += Number(o.total_ngn || 0); byClient[k].paid += Number(o.paid_ngn || 0); byClient[k].orders++ }
  const cats = {}
  for (const x of inc) cats[x.category || 'Other'] = (cats[x.category || 'Other'] || 0) + Number(x.amount_ngn)
  const methods = {}
  for (const p of pays) { const m = p.method || 'paystack'; methods[m] = (methods[m] || 0) + Number(p.amount_ngn) }
  const priced = orders.filter((o) => Number(o.total_ngn) > 0)
  res.json({
    billed, collected, outstanding: Math.max(0, billed - collected),
    collectionRate: billed ? Math.round((collected / billed) * 100) : 0,
    avgOrder: priced.length ? Math.round(billed / priced.length) : 0, orders: orders.length,
    thisMonth: incBetween(ms, today), thisWeek: incBetween(ws, today), lastMonth: incBetween(lms, addDays(ms, -1)), today: incBetween(today, today),
    expensesMonth: sum(tx.filter((x) => x.type === 'expense' && x.occurred_on >= ms), (x) => Number(x.amount_ngn)),
    trend: trendOf(tx),
    byCategory: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    byType: ['custom', 'rtw'].map((t) => ({ name: t === 'custom' ? 'Bespoke' : 'Ready-to-wear', total: sum(orders.filter((o) => o.type === t), (o) => Number(o.total_ngn || 0)), count: orders.filter((o) => o.type === t).length })),
    byMethod: Object.entries(methods).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    topClients: Object.values(byClient).sort((a, b) => b.paid - a.paid).slice(0, 5),
  })
}))

/* ---------- search (command palette) ---------- */
r.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase()
  if (q.length < 2) return res.json({ clients: [], orders: [] })
  const safe = q.replace(/[%,()]/g, ' ')
  const [cli, ord] = await Promise.all([
    db.from('profiles').select('id,full_name,phone,email').or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%,email.ilike.%${safe}%`).eq('role', 'client').limit(6),
    db.from('orders').select('id,order_no,status,stage,total_ngn,profiles(full_name),products(name),details').order('created_at', { ascending: false }).limit(300),
  ])
  const orders = (ord.data || []).filter((o) => `${orderCode(o)} ${o.profiles?.full_name || ''} ${o.products?.name || ''}`.toLowerCase().includes(q)).slice(0, 6)
  res.json({ clients: cli.data || [], orders })
}))

/* ---------- alerts (bell) ---------- */
r.get('/alerts', wrap(async (req, res) => {
  const today = todayStr()
  if (req.staff === 'tailor') { // only their own overdue work
    const names = await myNames(req)
    const mine = names.length ? (await db.from('orders').select(ORDER_COLS).in('assigned_to', names).limit(500)).data || [] : []
    return res.json(mine.filter((o) => isActive(o) && o.due_date && o.due_date < today).slice(0, 8).map((o) => ({ id: `od-${o.id}`, tone: 'rose', title: `${orderCode(o)} is overdue`, detail: `Due ${o.due_date}`, link: `/admin/orders?o=${o.id}` })))
  }
  const [ordersQ, matsQ, bookQ, bdayQ] = await Promise.all([
    db.from('orders').select(ORDER_COLS).limit(2000),
    db.from('materials').select('id,name,stock,reorder_level,unit'),
    db.from('bookings').select('*').eq('date', today).neq('status', 'cancelled'),
    db.from('profiles').select('id,full_name,birthday').not('birthday', 'is', null),
  ])
  const orders = ordersQ.data || [], out = []
  const reqs = orders.filter((o) => o.status === 'requested')
  if (reqs.length) out.push({ id: 'req', tone: 'gold', title: `${reqs.length} new request${reqs.length > 1 ? 's' : ''}`, detail: 'Waiting for a quote', link: '/admin/orders?f=requests' })
  for (const o of orders.filter((o) => isActive(o) && o.due_date && o.due_date < today).slice(0, 5)) out.push({ id: `od-${o.id}`, tone: 'rose', title: `${orderCode(o)} is overdue`, detail: `${o.profiles?.full_name || 'Customer'} · due ${o.due_date}`, link: `/admin/orders?o=${o.id}` })
  const unpaidDone = orders.filter((o) => o.stage === 'Ready' && Number(o.total_ngn) > Number(o.paid_ngn || 0) && o.status !== 'cancelled')
  for (const o of unpaidDone.slice(0, 4)) out.push({ id: `bal-${o.id}`, tone: 'amber', title: `${orderCode(o)} is ready with a balance`, detail: `${o.profiles?.full_name || 'Customer'} owes ₦${(Number(o.total_ngn) - Number(o.paid_ngn || 0)).toLocaleString()}`, link: `/admin/orders?o=${o.id}` })
  for (const m of (matsQ.data || []).filter((m) => Number(m.stock) <= Number(m.reorder_level)).slice(0, 4)) out.push({ id: `mat-${m.id}`, tone: 'amber', title: `Low stock: ${m.name}`, detail: `${m.stock} ${m.unit} left`, link: '/admin/inventory' })
  const bt = bookQ.data || []
  if (bt.length) out.push({ id: 'bk', tone: 'sky', title: `${bt.length} appointment${bt.length > 1 ? 's' : ''} today`, detail: bt.map((b) => `${b.slot} ${b.name || ''}`).join(' · '), link: '/admin/schedule' })
  for (const p of (bdayQ.data || []).filter((p) => daysUntil(p.birthday) === 0)) out.push({ id: `bd-${p.id}`, tone: 'plum', title: `${p.full_name || 'A customer'}'s birthday today`, detail: 'Send a warm message', link: `/admin/customers/${p.id}` })
  try { // a backup that is missing or too old is the same as no backup
    if (can(req.staff, 'backup')) { const { data, error } = await db.from('backup_runs').select('status,created_at').order('created_at', { ascending: false }).limit(30); if (!error) { const st = backupStatus(data || []); if (st.state !== 'ok') out.push({ id: 'backup', tone: 'rose', title: st.state === 'never' ? 'No backup has been made yet' : `Last backup was ${st.days} days ago`, detail: 'Make one now so your customer and order data is safe', link: '/admin/settings?tab=backups' }) } }
  } catch { /* backups not set up yet */ }
  try { // customer reviews waiting for approval
    if (can(req.staff, 'reviews')) { const { count } = await db.from('reviews').select('id', { count: 'exact', head: true }).eq('status', 'pending'); if (count) out.push({ id: 'rev', tone: 'plum', title: `${count} review${count > 1 ? 's' : ''} to approve`, detail: 'Customers are waiting to be featured', link: '/admin/reviews' }) }
  } catch { /* reviews table not set up yet */ }
  try { // follow-ups waiting to be sent (owner + front desk)
    if (can(req.staff, 'followups')) { const f = await buildFollowups(req); if (f.counts.todo) out.push({ id: 'fu', tone: 'sage', title: `${f.counts.todo} follow-up${f.counts.todo > 1 ? 's' : ''} to send`, detail: 'Payment, delivery and fitting messages', link: '/admin/followups' }) }
  } catch { /* follow-ups table not set up yet */ }
  res.json(out)
}))

/* ---------- schedule ---------- */
r.get('/schedule', wrap(async (req, res) => {
  const from = String(req.query.from || monthStart(todayStr())), to = String(req.query.to || addDays(from, 41))
  if (req.staff === 'tailor') {
    const names = await myNames(req)
    const [o, t] = await Promise.all([
      names.length ? db.from('orders').select(ORDER_COLS).in('assigned_to', names).gte('due_date', from).lte('due_date', to).limit(500) : { data: [] },
      db.from('tasks').select('*, orders(order_no, id)').gte('due_date', from).lte('due_date', to).eq('done', false).in('assignee', names.length ? names : ['\u0000']),
    ])
    return res.json({ bookings: [], due: (o.data || []).filter(isActive).map(redactOrder), tasks: t.data || [] })
  }
  const [b, o, t] = await Promise.all([
    db.from('bookings').select('*').gte('date', from).lte('date', to).order('date').order('slot'),
    db.from('orders').select(ORDER_COLS).gte('due_date', from).lte('due_date', to).limit(500),
    db.from('tasks').select('*, orders(order_no, id, profiles(full_name))').gte('due_date', from).lte('due_date', to).eq('done', false),
  ])
  res.json({ bookings: must(b), due: must(o).filter(isActive), tasks: must(t) })
}))

r.post('/bookings', wrap(async (req, res) => {
  const row = pick(req.body, ['user_id', 'type', 'date', 'slot', 'name', 'phone', 'email', 'notes'])
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '') || !row.slot) return bad(res, 'Choose a date and time')
  if (!row.name?.trim()) return bad(res, 'Add the customer’s name')
  const { data, error } = await db.from('bookings').insert({ ...row, status: 'confirmed' }).select().single()
  if (error?.code === '23505') return bad(res, 'That time is already booked.', 409)
  if (error) return bad(res, error.message)
  res.status(201).json(data)
}))

/* ---------- orders: create, payments, timeline, delete ---------- */

r.post('/orders', wrap(async (req, res) => {
  const b = req.body || {}
  if (!b.client_id) return bad(res, 'Choose a customer')
  const items = cleanItems(b.items)
  const itemsTotal = sum(items, (i) => i.qty * i.price)
  const total = num(b.total_ngn) > 0 ? num(b.total_ngn) : itemsTotal
  const row = {
    client_id: b.client_id, type: b.type === 'rtw' ? 'rtw' : 'custom', stage: b.stage || 'Consultation',
    status: total > 0 ? 'quoted' : 'requested', total_ngn: total > 0 ? total : null, items,
    details: pick(b.details, ['fabric', 'silhouette', 'sleeve', 'occasion', 'notes']), measurements: b.measurements || {},
    inspiration_urls: (b.inspiration_urls || []).slice(0, 10), due_date: b.due_date || null,
    assigned_to: b.assigned_to || null, internal_notes: b.internal_notes || null, priority: b.priority === 'rush' ? 'rush' : 'normal',
    product_id: b.product_id || null,
  }
  const o = must(await db.from('orders').insert(row).select('*, profiles(full_name,phone,walk_in)').single())
  await addEvent(o.id, { kind: 'created', title: 'Order created', detail: total > 0 ? `Quoted ₦${total.toLocaleString()}` : 'Awaiting a quote', actor: req.profile?.full_name })
  if (num(b.deposit_ngn) > 0 && total > 0) {
    const { error } = await db.rpc('record_payment', { p_order: o.id, p_amount: num(b.deposit_ngn), p_method: b.deposit_method || 'cash', p_note: 'Deposit', p_by: req.user.id === '00000000-0000-0000-0000-000000000001' ? null : req.user.id })
    if (error) return bad(res, `Order created, but the deposit failed: ${error.message}`)
    await addEvent(o.id, { kind: 'payment', title: `Deposit ₦${num(b.deposit_ngn).toLocaleString()} received`, detail: b.deposit_method || 'cash', actor: req.profile?.full_name })
  }
  if (!o.profiles?.walk_in) await tell(o.client_id, { title: `New order ${orderCode(o)}`, body: 'The studio has opened an order for you.', link: '/dashboard/orders', kind: 'order' })
  res.status(201).json(must(await db.from('orders').select('*, profiles(full_name, phone, email), products(name), fitting_media(*)').eq('id', o.id).single()))
}))

r.post('/orders/:id/payments', wrap(async (req, res) => {
  const { amount, method, note } = req.body || {}
  const by = req.user.id === '00000000-0000-0000-0000-000000000001' ? null : req.user.id
  const { data: ref, error } = await db.rpc('record_payment', { p_order: req.params.id, p_amount: num(amount), p_method: ['cash', 'transfer', 'pos', 'other'].includes(method) ? method : 'cash', p_note: note || null, p_by: by })
  if (error) return bad(res, error.message)
  const o = must(await db.from('orders').select('*, profiles(full_name, phone, email), products(name), fitting_media(*)').eq('id', req.params.id).single())
  await addEvent(o.id, { kind: 'payment', title: `Payment of ₦${num(amount).toLocaleString()} recorded`, detail: `${method || 'cash'}${note ? ` · ${note}` : ''}`, actor: req.profile?.full_name })
  await tell(o.client_id, { title: 'Payment received', body: `We received ₦${num(amount).toLocaleString()} for ${orderCode(o)}. Thank you!`, link: '/dashboard/payments', kind: 'payment' })
  res.json({ reference: ref, order: o })
}))

r.get('/orders/:id/events', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  const { data } = await db.from('order_events').select('*').eq('order_id', req.params.id).order('created_at', { ascending: false }).limit(100)
  res.json((data || []).filter((e) => req.staff !== 'tailor' || TAILOR_EVENT_KINDS.includes(e.kind)))
}))
r.post('/orders/:id/events', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  const title = String(req.body?.title || '').trim()
  if (!title) return bad(res, 'Write a note')
  res.status(201).json(must(await db.from('order_events').insert({ order_id: req.params.id, kind: 'note', title, actor: req.profile?.full_name }).select().single()))
}))

r.delete('/orders/:id', wrap(async (req, res) => {
  const o = must(await db.from('orders').select('paid_ngn').eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  if (Number(o.paid_ngn) > 0) return bad(res, 'This order has payments on it. Archive or cancel it instead.')
  must(await db.from('orders').delete().eq('id', req.params.id))
  res.json({ ok: true })
}))

r.get('/invoice/:id', wrap(async (req, res) => {
  const o = must(await db.from('orders').select('*, profiles(full_name, phone), products(name)').eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  res.json({ ...(await buildInvoice(o)), share_token: o.share_token })
}))

r.get('/payments', wrap(async (_req, res) => {
  const { data, error } = await db.from('payments').select('*, orders(id,order_no,type,details,products(name)), profiles(full_name)').eq('status', 'success').order('paid_at', { ascending: false }).limit(300)
  if (error) return bad(res, error.message)
  res.json(data || [])
}))

/* ---------- customers: create (walk-ins get an account the studio manages) ---------- */
r.post('/clients', wrap(async (req, res) => {
  const b = req.body || {}
  const name = String(b.full_name || '').trim()
  if (!name) return bad(res, 'Enter the customer’s name')
  const phone = String(b.phone || '').trim()
  if (phone) {
    const dupe = await db.from('profiles').select('id,full_name').eq('phone', phone).limit(1)
    if (dupe.data?.length) return bad(res, `${dupe.data[0].full_name || 'A customer'} already has this phone number.`, 409)
  }
  const email = String(b.email || '').trim().toLowerCase()
  const authEmail = email || `walkin-${crypto.randomUUID()}@clients.ellas.local`
  const { data, error } = await db.auth.admin.createUser({ email: authEmail, password: crypto.randomBytes(18).toString('base64url'), email_confirm: true, user_metadata: { full_name: name } })
  if (error) return bad(res, /already|registered|exists/i.test(error.message) ? 'A customer with this email already exists.' : error.message, /already|registered|exists/i.test(error.message) ? 409 : 400)
  const row = { id: data.user.id, full_name: name, phone: phone || null, email: email || null, role: 'client', walk_in: !email, notes: b.notes || null, gender: b.gender || null, birthday: b.birthday || null, address: b.address || null, tags: Array.isArray(b.tags) ? b.tags.slice(0, 8) : [] }
  res.status(201).json(must(await db.from('profiles').upsert(row).select().single()))
}))

/* ---------- team ---------- */
r.get('/team', wrap(async (req, res) => {
  const [m, t, o] = await Promise.all([
    db.from('team_members').select('*').order('created_at'),
    db.from('tasks').select('assignee,done,due_date,labor_cost_ngn'),
    db.from('orders').select('assigned_to,status,archived,due_date').not('assigned_to', 'is', null),
  ])
  if (m.error) return bad(res, m.error.message)
  const today = todayStr()
  const owner = req.staff === 'owner'
  res.json((m.data || []).map((p) => {
    const tasks = (t.data || []).filter((x) => x.assignee === p.name), orders = (o.data || []).filter((x) => x.assigned_to === p.name && isActive(x))
    const pub = owner ? p : { id: p.id, name: p.name, role: p.role, active: p.active }
    return { ...pub, open_tasks: tasks.filter((x) => !x.done).length, overdue: tasks.filter((x) => !x.done && x.due_date && x.due_date < today).length, active_orders: orders.length, earned: !owner ? undefined : sum(tasks.filter((x) => x.done), (x) => Number(x.labor_cost_ngn || 0)) }
  }))
}))
r.post('/team', wrap(async (req, res) => {
  const row = pick(req.body, ['name', 'role', 'phone', 'email'])
  if (!row.name?.trim()) return bad(res, 'Enter a name')
  res.status(201).json(must(await db.from('team_members').insert(row).select().single()))
}))
r.patch('/team/:id', wrap(async (req, res) => { res.json(must(await db.from('team_members').update(pick(req.body, ['name', 'role', 'phone', 'email', 'active'])).eq('id', req.params.id).select().single())) }))
r.delete('/team/:id', wrap(async (req, res) => { must(await db.from('team_members').delete().eq('id', req.params.id)); res.json({ ok: true }) }))

/* ---------- settings ---------- */
r.get('/settings', wrap(async (_req, res) => {
  const out = {}
  for (const k of SETTING_KEYS) out[k] = await getSetting(k)
  res.json(out)
}))
r.put('/settings/:key', wrap(async (req, res) => {
  const key = req.params.key
  if (!SETTING_KEYS.includes(key)) return bad(res, 'Unknown setting', 404)
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const allowed = Object.keys(DEFAULTS[key])
  const value = pick(body, allowed)
  if (key === 'invoice' && value.prefix !== undefined) value.prefix = String(value.prefix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'EC'
  if (key === 'site' && value.gallery) value.gallery = (value.gallery || []).filter((g) => g?.src).slice(0, 60).map((g) => ({ src: g.src, cat: g.cat || 'Runway' }))
  if (key === 'estimator') Object.assign(value, cleanEstimator(value))
  if (key === 'timeline') Object.assign(value, cleanTimeline(value))
  if (key === 'policy') Object.assign(value, cleanPolicy(value))
  if (key === 'business' && value.whatsapp) value.whatsapp = normalizePhone(value.whatsapp) || String(value.whatsapp).replace(/\D/g, '')
  res.json(await putSetting(key, { ...(await getSetting(key)), ...value }))
}))

export default r
