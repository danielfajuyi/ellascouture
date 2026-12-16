import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, bad } from '../lib/util.js'
import { hasV9, hasV8 } from '../lib/schema.js'
import { computeAnalytics, normalizeSource } from '../lib/analyticsCore.js'

const admin = Router()
// Older rows hold a raw referrer address; show them under the same tidy labels. Missing means "not recorded", not "direct".
const tidy = (rows) => rows.map((r) => ({ ...r, source: r.source ? normalizeSource(r.source) : null }))

admin.get('/analytics', wrap(async (req, res) => {
  const days = [0, 30, 90, 180, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 90
  const since = days > 0 ? new Date(Date.now() - days * 2 * 864e5 - 864e5 * 35).toISOString() : null // twice the period (for the comparison) plus a month so the 6-month trend has data
  const v9 = await hasV9()
  const limit = (q) => (since ? q.gte('created_at', new Date(Date.now() - Math.max(days * 2, 190) * 864e5).toISOString()) : q).limit(5000)
  const [o, q, b, m, pr, p] = await Promise.all([
    limit(db.from('orders').select(`id,created_at,status,paid_ngn,total_ngn,quote_request_id,client_id,product_id,details${v9 ? ',source' : ''}`)),
    limit(db.from('quote_requests').select('id,created_at,submitted_at,status,source,order_id,inputs')),
    limit(db.from('bookings').select(`id,created_at,status${v9 ? ',source' : ''}`)),
    limit(db.from('contact_messages').select(`id,created_at${v9 ? ',source' : ''}`)),
    db.from('products').select('id,name').limit(1000),
    v9 ? db.from('profiles').select('id,source').not('source', 'is', null).limit(5000) : { data: [] },
  ])
  const quotesOk = !q.error // before migration v7 there are no quote requests: that is fine
  if (o.error) return bad(res, o.error.message)
  res.json({ ...computeAnalytics({ orders: tidy(o.data || []), quotes: quotesOk ? tidy(q.data || []) : [], bookings: tidy(b.data || []), messages: tidy(m.data || []), products: pr.data || [], profiles: tidy(p.data || []) }, { days }), ready: { sources: v9, quotes: quotesOk, repeat: await hasV8() } })
}))
export default admin
