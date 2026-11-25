import { Router } from 'express'
import crypto from 'crypto'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'
import { buildInvoice, orderCode } from '../lib/invoice.js'
import { addEvent } from '../lib/inbox.js'

const r = Router()
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

r.get('/me', requireAuth, (req, res) => res.json({ ...req.profile, email: req.user.email }))

r.patch('/me', requireAuth, wrap(async (req, res) => {
  const patch = pick(req.body, ['full_name', 'phone', 'birthday', 'address', 'gender', 'prefs'])
  if (patch.birthday === '') patch.birthday = null
  if (patch.prefs && typeof patch.prefs !== 'object') delete patch.prefs
  res.json(must(await db.from('profiles').update(patch).eq('id', req.user.id).select().single()))
}))

// Explicit columns: the studio's internal notes and tailor assignments are never sent to customers.
const MY_ORDER = 'id,order_no,type,stage,status,total_ngn,paid_ngn,due_date,delivered_on,details,measurements,inspiration_urls,items,created_at,product_id,size,share_token,priority,archived,products(name,images)'
r.get('/orders', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('orders').select(MY_ORDER).eq('client_id', req.user.id).order('created_at', { ascending: false })))
}))

// One order with its timeline, fitting media and payments.
r.get('/orders/:id', requireAuth, wrap(async (req, res) => {
  const o = must(await db.from('orders').select(MY_ORDER).eq('id', req.params.id).eq('client_id', req.user.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const [events, media, pays] = await Promise.all([
    db.from('order_events').select('id,kind,title,detail,created_at').eq('order_id', o.id).neq('kind', 'note').order('created_at', { ascending: false }).limit(60),
    db.from('fitting_media').select('*').eq('order_id', o.id).order('created_at', { ascending: false }),
    db.from('payments').select('reference,amount_ngn,paid_at,method').eq('order_id', o.id).eq('status', 'success').order('paid_at', { ascending: false }),
  ])
  res.json({ ...o, events: events.data || [], media: media.data || [], payments: pays.data || [] })
}))

r.get('/orders/:id/invoice', requireAuth, wrap(async (req, res) => {
  const o = must(await db.from('orders').select('*, profiles(full_name, phone), products(name)').eq('id', req.params.id).eq('client_id', req.user.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  res.json({ ...(await buildInvoice(o)), share_token: o.share_token })
}))

// A compact home screen for the client dashboard.
r.get('/me/dashboard', requireAuth, wrap(async (req, res) => {
  const today = ymd(new Date())
  const [orders, next, media, unread, gifts] = await Promise.all([
    db.from('orders').select(MY_ORDER).eq('client_id', req.user.id).order('created_at', { ascending: false }),
    db.from('bookings').select('*').eq('user_id', req.user.id).gte('date', today).neq('status', 'cancelled').order('date').order('slot').limit(3),
    db.from('fitting_media').select('*, orders!inner(client_id)').eq('orders.client_id', req.user.id).order('created_at', { ascending: false }).limit(6),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', req.user.id).eq('read', false),
    db.from('gift_cards').select('balance_ngn').eq('buyer_id', req.user.id).eq('status', 'active'),
  ])
  const all = must(orders)
  res.json({
    orders: all,
    appointments: next.data || [],
    media: (media.data || []).map(({ orders: _o, ...m }) => m),
    unread: unread.count || 0,
    giftBalance: (gifts.data || []).reduce((s, g) => s + Number(g.balance_ngn || 0), 0),
  })
}))

// In-app notifications
r.get('/notifications', requireAuth, wrap(async (req, res) => {
  const { data } = await db.from('notifications').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(60)
  res.json(data || [])
}))
r.post('/notifications/read', requireAuth, wrap(async (req, res) => {
  let q = db.from('notifications').update({ read: true }).eq('user_id', req.user.id).eq('read', false)
  if (Array.isArray(req.body?.ids) && req.body.ids.length) q = q.in('id', req.body.ids)
  must(await q)
  res.json({ ok: true })
}))

// Gift cards the signed-in client bought
r.get('/me/gift-cards', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('gift_cards').select('id,code,amount_ngn,balance_ngn,status,recipient_name,created_at').eq('buyer_id', req.user.id).order('created_at', { ascending: false })))
}))

// Cancel one of my own appointments
r.post('/bookings/:id/cancel', requireAuth, wrap(async (req, res) => {
  const b = must(await db.from('bookings').select('id,user_id,date,slot').eq('id', req.params.id).maybeSingle())
  if (!b || b.user_id !== req.user.id) return bad(res, 'Appointment not found', 404)
  res.json(must(await db.from('bookings').update({ status: 'cancelled' }).eq('id', b.id).select().single()))
}))

r.post('/orders', requireAuth, wrap(async (req, res) => {
  const b = req.body || {}
  if (!['rtw', 'custom'].includes(b.type)) return bad(res, 'Invalid order type')
  const row = { client_id: req.user.id, type: b.type, status: b.type === 'rtw' ? 'pending_payment' : 'requested' }
  if (b.type === 'rtw') {
    const p = must(await db.from('products').select('id,price_ngn,in_stock').eq('id', b.product_id).maybeSingle())
    if (!p || !p.in_stock || !b.size) return bad(res, 'Choose an available piece and size')
    Object.assign(row, { product_id: p.id, size: b.size, total_ngn: p.price_ngn })
  } else {
    Object.assign(row, {
      product_id: b.product_id || null,
      details: pick(b.details, ['fabric', 'silhouette', 'sleeve', 'occasion', 'notes']),
      measurements: b.measurements || {},
      inspiration_urls: (b.inspiration_urls || []).slice(0, 10),
      due_date: b.due_date || null,
    })
  }
  res.status(201).json(must(await db.from('orders').insert(row).select().single()))
}))

r.get('/measurements', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('measurement_profiles').select('*').eq('client_id', req.user.id).order('created_at', { ascending: false })))
}))
r.post('/measurements', requireAuth, wrap(async (req, res) => {
  const { name, values, photos, note } = req.body || {}
  if (!values || typeof values !== 'object') return bad(res, 'Add your measurements')
  res.status(201).json(must(await db.from('measurement_profiles').insert({ client_id: req.user.id, name: name || 'My measurements', values, photos: (photos || []).slice(0, 12), note: note || null, taken_by: 'You' }).select().single()))
}))
r.patch('/measurements/:id', requireAuth, wrap(async (req, res) => {
  const patch = pick(req.body, ['name', 'values', 'photos', 'note'])
  res.json(must(await db.from('measurement_profiles').update(patch).eq('id', req.params.id).eq('client_id', req.user.id).select().single()))
}))
r.delete('/measurements/:id', requireAuth, wrap(async (req, res) => {
  must(await db.from('measurement_profiles').delete().eq('id', req.params.id).eq('client_id', req.user.id))
  res.json({ ok: true })
}))

// Upcoming appointments for the signed-in client
r.get('/me/fittings', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('bookings').select('*').eq('user_id', req.user.id).gte('date', ymd(new Date())).neq('status', 'cancelled').order('date')))
}))

// Photos and videos the studio uploaded for the client's orders
r.get('/me/media', requireAuth, wrap(async (req, res) => {
  const ids = must(await db.from('orders').select('id').eq('client_id', req.user.id)).map((o) => o.id)
  if (!ids.length) return res.json([])
  res.json(must(await db.from('fitting_media').select('*').in('order_id', ids).order('created_at', { ascending: false })))
}))

// Signed Cloudinary upload: the API secret never leaves the server.
r.get('/uploads/signature', requireAuth, (req, res) => {
  const folder = req.query.folder === 'fitting' && req.profile?.role === 'admin' ? 'ellas/fitting' : 'ellas/inspiration'
  const timestamp = Math.round(Date.now() / 1000)
  const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`).digest('hex')
  res.json({ signature, timestamp, folder, apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME })
})

// Creates a gift card as "pending". It becomes active when Paystack confirms payment.
r.post('/gift-cards', requireAuth, wrap(async (req, res) => {
  const b = req.body || {}
  const min = Number(process.env.GIFT_MIN_NGN || 5000), max = Number(process.env.GIFT_MAX_NGN || 1000000)
  const amount = Number(b.amount_ngn)
  if (!(amount >= min && amount <= max)) return bad(res, `Amount must be between ${min} and ${max} NGN`)
  const code = 'ELLA-' + [0, 1].map(() => crypto.randomBytes(3).toString('hex').toUpperCase()).join('-')
  const row = { code, amount_ngn: amount, balance_ngn: amount, status: 'pending', buyer_id: req.user.id,
    ...pick(b, ['recipient_name', 'recipient_contact', 'sender_name', 'message', 'send_on']) }
  res.status(201).json(must(await db.from('gift_cards').insert(row).select('id,amount_ngn,status').single()))
}))

// Use a gift card balance towards an order
r.post('/gift-cards/redeem', requireAuth, wrap(async (req, res) => {
  const { code, order_id } = req.body || {}
  if (!code?.trim() || !order_id) return bad(res, 'Enter a gift card code')
  const { data, error } = await db.rpc('redeem_gift_card', { p_code: code, p_order: order_id, p_user: req.user.id })
  if (error) return bad(res, error.message)
  res.json({ applied_ngn: Number(data) })
}))

export default r
