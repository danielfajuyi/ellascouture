import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { assertOrderAccess } from '../lib/scope.js'
import { ready } from '../lib/schema.js'
import * as L from '../lib/libraryCore.js'

const NOT_READY = 'Run server/supabase/migration_v8.sql in Supabase first (design library).'
const hasTable = () => ready('library', 'design_library', 'id')
const admin = Router()
const all = async () => must(await db.from('design_library').select('*').order('created_at', { ascending: false }).limit(1000))

admin.get('/library', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const items = await all()
  const tags = (typeof req.query.tags === 'string' ? req.query.tags.split(',') : [])
  res.json({ items: L.filterLibrary(items, { q: req.query.q, kind: req.query.kind, tags, archived: req.query.archived === '1' }), allTags: [...new Set(items.filter((i) => !i.archived).flatMap((i) => i.tags || []))].sort() })
}))
admin.post('/library', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const c = L.cleanItem(req.body)
  if (!c.ok) return bad(res, c.error)
  res.status(201).json(must(await db.from('design_library').insert({ ...c.row, created_by: req.user.id, created_by_name: req.profile?.full_name || null }).select().single()))
}))
admin.patch('/library/:id', wrap(async (req, res) => {
  const c = L.cleanItem(req.body, { partial: true })
  if (!c.ok) return bad(res, c.error)
  res.json(must(await db.from('design_library').update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', req.params.id).select().single()))
}))
// Keep a finished design for next time: tags, fabric, notes and photos come from the order.
admin.post('/library/from-order/:orderId', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const o = must(await db.from('orders').select('id,order_no,details,inspiration_urls').eq('id', req.params.orderId).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  const media = await db.from('fitting_media').select('url,kind').eq('order_id', o.id).limit(12)
  const c = L.fromOrder(o, { title: req.body?.title, kind: L.KINDS.includes(req.body?.kind) ? req.body.kind : 'pattern', images: (media.data || []).filter((m) => m.kind !== 'video').map((m) => m.url) })
  if (!c.ok) return bad(res, c.error)
  const row = must(await db.from('design_library').insert({ ...c.row, source_order_id: o.id, created_by: req.user.id, created_by_name: req.profile?.full_name || null }).select().single())
  await db.from('order_library').upsert({ order_id: o.id, library_id: row.id, attached_by_name: req.profile?.full_name || null })
  res.status(201).json(row)
}))

// On an order: what is attached, and what the order's details suggest.
admin.get('/orders/:id/library', wrap(async (req, res) => {
  await assertOrderAccess(req, req.params.id)
  if (!(await hasTable())) return bad(res, NOT_READY)
  const o = must(await db.from('orders').select('id,details').eq('id', req.params.id).maybeSingle())
  const links = must(await db.from('order_library').select('library_id').eq('order_id', req.params.id))
  const items = await all(), have = new Set(links.map((l) => l.library_id))
  res.json({ attached: items.filter((i) => have.has(i.id)), suggested: L.suggestFor(o, items.filter((i) => !have.has(i.id))) })
}))
admin.post('/orders/:id/library', wrap(async (req, res) => {
  if (!req.body?.library_id) return bad(res, 'Choose an item.')
  const it = must(await db.from('design_library').select('id,archived').eq('id', req.body.library_id).maybeSingle())
  if (!it || it.archived) return bad(res, 'That item is not available.', 404)
  must(await db.from('order_library').upsert({ order_id: req.params.id, library_id: it.id, attached_by_name: req.profile?.full_name || null }))
  res.status(201).json({ ok: true })
}))
admin.delete('/orders/:id/library/:libId', wrap(async (req, res) => {
  must(await db.from('order_library').delete().eq('order_id', req.params.id).eq('library_id', req.params.libId))
  res.json({ ok: true })
}))
export default admin
