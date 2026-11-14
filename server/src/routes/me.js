import { Router } from 'express'
import crypto from 'crypto'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'

const r = Router()
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

r.get('/me', requireAuth, (req, res) => res.json({ ...req.profile, email: req.user.email }))

r.patch('/me', requireAuth, wrap(async (req, res) => {
  const patch = pick(req.body, ['full_name', 'phone'])
  res.json(must(await db.from('profiles').update(patch).eq('id', req.user.id).select().single()))
}))

r.get('/orders', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('orders').select('*, products(name, images)').eq('client_id', req.user.id).order('created_at', { ascending: false })))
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
  const { name, values } = req.body || {}
  if (!values || typeof values !== 'object') return bad(res, 'Add your measurements')
  res.status(201).json(must(await db.from('measurement_profiles').insert({ client_id: req.user.id, name: name || 'My measurements', values }).select().single()))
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
