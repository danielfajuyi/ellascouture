import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { itemsOf, orderCode } from '../lib/invoice.js'
import { writeAudit } from '../lib/audit.js'

const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'there'
const shortName = (n) => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0] || '' }
const tidy = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)
const TOKEN = /^[a-f0-9]{24,64}$/

/* ------------------------- PUBLIC (no sign-in; the order's private link is the key) ------------------------- */
export const publicReviews = Router()
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 40 })

// Reviews the studio approved AND the customer allowed us to publish.
publicReviews.get('/reviews', wrap(async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60')
  const { data, error } = await db.from('reviews').select('id,rating,body,display_name,reply,featured,created_at').eq('status', 'approved').eq('consent', true).order('featured', { ascending: false }).order('created_at', { ascending: false }).limit(60)
  if (error) return res.json({ stats: { avg: 0, count: 0 }, reviews: [] }) // not set up yet: the site simply shows nothing
  const rows = data || [], count = rows.length
  res.json({ stats: { count, avg: count ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0 }, reviews: rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, name: r.display_name || 'Verified client', reply: r.reply, featured: r.featured, created_at: r.created_at })) })
}))

async function orderByToken(token) {
  if (!TOKEN.test(String(token || ''))) return null
  return must(await db.from('orders').select('id,order_no,status,client_id,items,details,products(name),profiles(full_name)').eq('share_token', token).maybeSingle())
}

publicReviews.get('/review/:token', limiter, wrap(async (req, res) => {
  const o = await orderByToken(req.params.token)
  if (!o) return bad(res, 'This link is not valid.', 404)
  const ex = await db.from('reviews').select('rating').eq('order_id', o.id).maybeSingle()
  res.json({ name: first(o.profiles?.full_name), display_name: shortName(o.profiles?.full_name), piece: itemsOf(o)[0]?.name || 'your order', eligible: o.status === 'completed', reviewed: Boolean(ex.data), rating: ex.data?.rating || null })
}))

publicReviews.post('/review/:token', limiter, wrap(async (req, res) => {
  const o = await orderByToken(req.params.token)
  if (!o) return bad(res, 'This link is not valid.', 404)
  if (o.status !== 'completed') return bad(res, 'You can leave a review once your order has been delivered.')
  const rating = Number(req.body?.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Choose a rating from 1 to 5 stars')
  const body = tidy(req.body?.body, 1500)
  if (rating <= 3 && !body) return bad(res, 'Please tell us a little about your experience so we can put things right.')
  const row = { order_id: o.id, client_id: o.client_id, rating, body: body || null, display_name: tidy(req.body?.display_name, 60) || shortName(o.profiles?.full_name), consent: Boolean(req.body?.consent), status: 'pending' }
  const { error } = await db.from('reviews').insert(row)
  if (error?.code === '23505') return bad(res, 'You have already shared your thoughts on this order. Thank you!', 409)
  if (error) return bad(res, /reviews/.test(error.message) ? 'Reviews are not available yet.' : error.message)
  await writeAudit({ actor: { id: o.client_id, full_name: o.profiles?.full_name, role: 'client' }, action: 'review.submitted', entity: 'reviews', entityId: o.id, summary: `${o.profiles?.full_name || 'A customer'} left a ${rating}-star review for ${orderCode(o)}`, ip: req.ip })
  res.status(201).json({ ok: true })
}))

/* ------------------------- ADMIN (mounted at /api/admin, behind the gate) ------------------------- */
const admin = Router()
admin.get('/reviews', wrap(async (req, res) => {
  let q = db.from('reviews').select('*, orders(id,order_no,items,details,products(name)), profiles:client_id(full_name,phone)').order('created_at', { ascending: false }).limit(300)
  if (req.query.status) q = q.eq('status', req.query.status)
  const { data, error } = await q
  if (error) return bad(res, /reviews/.test(error.message) ? 'Run server/supabase/migration_v6.sql in Supabase first (reviews).' : error.message)
  res.json((data || []).map(({ orders: o, profiles: p, ...r }) => ({ ...r, order_code: o ? orderCode(o) : '', piece: o ? itemsOf(o)[0]?.name : '', client: p?.full_name || r.display_name })))
}))

admin.patch('/reviews/:id', wrap(async (req, res) => {
  const patch = pick(req.body, ['status', 'featured', 'reply', 'body', 'display_name'])
  const cur = must(await db.from('reviews').select('id,consent,status').eq('id', req.params.id).maybeSingle())
  if (!cur) return bad(res, 'Review not found', 404)
  if (patch.status && !['pending', 'approved', 'hidden'].includes(patch.status)) return bad(res, 'Invalid status')
  if (patch.status === 'approved') {
    if (!cur.consent) return bad(res, 'This customer did not give permission to publish their review.')
    patch.approved_at = new Date().toISOString()
  }
  if (patch.status && patch.status !== 'approved') patch.featured = false
  if (patch.featured && (patch.status || cur.status) !== 'approved') return bad(res, 'Only approved reviews can be featured.')
  for (const k of ['reply', 'body', 'display_name']) if (k in patch) patch[k] = tidy(patch[k], k === 'display_name' ? 60 : 1500) || null
  res.json(must(await db.from('reviews').update(patch).eq('id', req.params.id).select().single()))
}))
admin.delete('/reviews/:id', wrap(async (req, res) => { must(await db.from('reviews').delete().eq('id', req.params.id)); res.json({ ok: true }) }))
export default admin
