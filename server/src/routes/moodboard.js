import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'
import { assertOrderAccess } from '../lib/scope.js'
import { canAny } from '../lib/permissions.js'
import { addEvent, tell } from '../lib/inbox.js'
import { ready } from '../lib/schema.js'
import { orderCode } from '../lib/invoice.js'
import * as D from '../lib/moodCore.js'

const NOT_READY = 'Run server/supabase/migration_v8.sql in Supabase first (moodboard).'
const hasTable = () => ready('mood', 'mood_pins', 'id')

async function board(orderId) {
  const pins = must(await db.from('mood_pins').select('*').eq('order_id', orderId).order('created_at'))
  const ids = pins.map((p) => p.id)
  const comments = ids.length ? must(await db.from('mood_comments').select('*').in('pin_id', ids)) : []
  return D.attachComments(pins, comments)
}
// The client sees their own activity on the order; avoid one event per pin by saying it once every half hour.
async function noteOnce(order, actor) {
  const recent = await db.from('order_events').select('id').eq('order_id', order.id).eq('kind', 'mood').gte('created_at', new Date(Date.now() - 30 * 60_000).toISOString()).limit(1)
  if (!recent.data?.length) await addEvent(order.id, { kind: 'mood', title: `${actor} added to the moodboard`, actor })
}
const ownedOrder = async (userId, id) => must(await db.from('orders').select('id,order_no,client_id,status').eq('id', id).eq('client_id', userId).maybeSingle())

/* ------------------------- CLIENT ------------------------- */
export const clientMood = Router()
clientMood.get('/orders/:id/moodboard', requireAuth, wrap(async (req, res) => {
  if (!(await hasTable())) return res.json([])
  if (!(await ownedOrder(req.user.id, req.params.id))) return bad(res, 'Order not found', 404)
  res.json(await board(req.params.id))
}))
clientMood.post('/orders/:id/moodboard/pins', requireAuth, wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY, 503)
  const o = await ownedOrder(req.user.id, req.params.id)
  if (!o) return bad(res, 'Order not found', 404)
  if (['cancelled'].includes(o.status)) return bad(res, 'This order is closed.')
  const count = (await db.from('mood_pins').select('id', { count: 'exact', head: true }).eq('order_id', o.id)).count || 0
  const c = D.cleanPin(req.body, { count })
  if (!c.ok) return bad(res, c.error)
  const row = must(await db.from('mood_pins').insert({ ...c.row, order_id: o.id, author_id: req.user.id, author_name: req.profile?.full_name || null, author_role: 'client' }).select().single())
  await noteOnce(o, req.profile?.full_name || 'The customer')
  res.status(201).json({ ...row, comments: [] })
}))
clientMood.post('/mood-pins/:id/comments', requireAuth, wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY, 503)
  const pin = must(await db.from('mood_pins').select('id,order_id').eq('id', req.params.id).maybeSingle())
  const o = pin && (await ownedOrder(req.user.id, pin.order_id))
  if (!o) return bad(res, 'Not found', 404)
  const count = (await db.from('mood_comments').select('id', { count: 'exact', head: true }).eq('pin_id', pin.id)).count || 0
  const c = D.cleanComment(req.body, { count })
  if (!c.ok) return bad(res, c.error)
  const row = must(await db.from('mood_comments').insert({ ...c.row, pin_id: pin.id, author_id: req.user.id, author_name: req.profile?.full_name || null, author_role: 'client' }).select().single())
  await noteOnce(o, req.profile?.full_name || 'The customer')
  res.status(201).json(row)
}))
clientMood.delete('/mood-pins/:id', requireAuth, wrap(async (req, res) => {
  const pin = must(await db.from('mood_pins').select('id,author_id,order_id').eq('id', req.params.id).maybeSingle())
  const o = pin && (await ownedOrder(req.user.id, pin.order_id))
  if (!o || !D.canRemovePin({ userId: req.user.id }, pin)) return bad(res, 'You can only remove your own pins.', 403)
  must(await db.from('mood_pins').delete().eq('id', pin.id))
  res.json({ ok: true })
}))

/* ------------------------- STAFF (owner, front desk, and a tailor on their own orders) ------------------------- */
const admin = Router()
const asStaff = (req) => ({ id: req.user.id, name: req.profile?.full_name || 'The studio' })
admin.get('/orders/:id/moodboard', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  if (!(await hasTable())) return bad(res, NOT_READY)
  res.json(await board(req.params.id))
}))
admin.post('/orders/:id/moodboard/pins', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  if (!(await hasTable())) return bad(res, NOT_READY)
  const o = must(await db.from('orders').select('id,order_no,client_id').eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const count = (await db.from('mood_pins').select('id', { count: 'exact', head: true }).eq('order_id', o.id)).count || 0
  const c = D.cleanPin(req.body, { count })
  if (!c.ok) return bad(res, c.error)
  const s = asStaff(req)
  const row = must(await db.from('mood_pins').insert({ ...c.row, order_id: o.id, author_id: s.id, author_name: s.name, author_role: 'staff' }).select().single())
  await tell(o.client_id, { title: `${s.name} added to your moodboard · ${orderCode(o)}`, body: c.row.note || 'Open your order to see it.', link: `/dashboard/orders/${o.id}`, kind: 'order' })
  res.status(201).json({ ...row, comments: [] })
}))
admin.post('/mood-pins/:id/comments', wrap(async (req, res) => {
  const pin = must(await db.from('mood_pins').select('id,order_id').eq('id', req.params.id).maybeSingle())
  if (!pin) return bad(res, 'Not found', 404)
  await assertOrderAccess(req, pin.order_id)
  const o = must(await db.from('orders').select('id,order_no,client_id').eq('id', pin.order_id).maybeSingle())
  const count = (await db.from('mood_comments').select('id', { count: 'exact', head: true }).eq('pin_id', pin.id)).count || 0
  const c = D.cleanComment(req.body, { count })
  if (!c.ok) return bad(res, c.error)
  const s = asStaff(req)
  const row = must(await db.from('mood_comments').insert({ ...c.row, pin_id: pin.id, author_id: s.id, author_name: s.name, author_role: 'staff' }).select().single())
  await tell(o.client_id, { title: `${s.name} commented on your moodboard · ${orderCode(o)}`, body: c.row.body.slice(0, 120), link: `/dashboard/orders/${o.id}`, kind: 'order' })
  res.status(201).json(row)
}))
admin.delete('/mood-pins/:id', wrap(async (req, res) => {
  const pin = must(await db.from('mood_pins').select('id,author_id,order_id').eq('id', req.params.id).maybeSingle())
  if (!pin) return bad(res, 'Not found', 404)
  await assertOrderAccess(req, pin.order_id)
  if (!D.canRemovePin({ userId: req.user.id, manager: canAny(req.staff, ['orders']) }, pin)) return bad(res, 'You can only remove your own pins.', 403)
  must(await db.from('mood_pins').delete().eq('id', pin.id))
  res.json({ ok: true })
}))
export default admin
