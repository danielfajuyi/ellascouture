import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { writeAudit } from '../lib/audit.js'
import { addEvent } from '../lib/inbox.js'
import { getSetting } from '../lib/settings.js'
import { ready } from '../lib/schema.js'
import { todayLagos } from '../lib/dates.js'
import { pushToStaff } from '../lib/push.js'
import * as M from '../lib/measureCore.js'

const NOT_READY = 'Run server/supabase/migration_v8.sql in Supabase first (measurement requests).'
const TOKEN = /^[a-f0-9]{24,64}$/
const hasTable = () => ready('measure_requests', 'measurement_requests', 'id')
const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'there'

/* ------------------------- PUBLIC: the client's private link (no sign-in) ------------------------- */
export const publicMeasure = Router()
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 60 })

async function find(token) {
  if (!TOKEN.test(String(token))) return null
  return must(await db.from('measurement_requests').select('*, profiles:client_id(full_name)').eq('token', token).maybeSingle())
}

publicMeasure.get('/measure/:token', limiter, wrap(async (req, res) => {
  const r = await find(req.params.token)
  if (!r) return bad(res, 'This link is not valid. Please ask the studio for a new one.', 404)
  const [ms, business] = await Promise.all([getSetting('measure'), getSetting('business')])
  const fields = M.fieldsOf(ms.fields).map((f) => ({ key: f.key, label: M.labelOf(f), group: f.group || 'Other', guide: M.GUIDE[f.key] || '' }))
  res.json({ name: first(r.profiles?.full_name), status: M.requestState(r), unit: r.unit, note: r.note, expires_at: r.expires_at, studio: business.name || 'Ella’s Couture', core: M.CORE.filter((k) => fields.some((f) => f.key === k)), fields })
}))

publicMeasure.post('/measure/:token', limiter, wrap(async (req, res) => {
  const r = await find(req.params.token)
  if (!r) return bad(res, 'This link is not valid. Please ask the studio for a new one.', 404)
  const state = M.requestState(r)
  if (state === 'submitted') return bad(res, 'Thank you, we already have your measurements.', 409)
  if (state !== 'pending') return bad(res, 'This link has expired. Please ask the studio to send a new one.', 410)
  const ms = await getSetting('measure')
  const c = M.cleanSelfMeasurements(req.body?.values, req.body?.unit === 'cm' ? 'cm' : 'in', ms.fields)
  if (!c.ok) return res.status(400).json({ error: c.errors[0].error, errors: c.errors, warnings: c.warnings })
  // Claim the request first so two quick taps cannot create two sets.
  const claim = await db.from('measurement_requests').update({ status: 'submitted', submitted_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'pending').select('id').maybeSingle()
  if (claim.error) return bad(res, claim.error.message)
  if (!claim.data) return bad(res, 'Thank you, we already have your measurements.', 409)
  const who = r.profiles?.full_name || 'The customer'
  const note = String(req.body?.note || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null
  const ins = await db.from('measurement_profiles').insert({ client_id: r.client_id, name: `Self-measured ${todayLagos()}`, values: c.values, photos: [], note: [note, c.warnings.length ? `Check at fitting: ${c.warnings.join('; ')}` : ''].filter(Boolean).join(' · ') || null, taken_by: `${who} (self)`, source: 'client', verified: false, request_id: r.id }).select('id').single()
  if (ins.error) { await db.from('measurement_requests').update({ status: 'pending', submitted_at: null }).eq('id', r.id); return bad(res, 'We could not save that. Please try again.', 500) }
  await db.from('measurement_requests').update({ profile_id: ins.data.id }).eq('id', r.id)
  await writeAudit({ actor: { id: r.client_id, full_name: who, role: 'client' }, action: 'measure.submitted', entity: 'measurement_requests', entityId: r.id, summary: `${who} entered their own measurements (${Object.keys(c.values).length} fields)`, ip: req.ip })
  if (r.order_id) await addEvent(r.order_id, { kind: 'status', title: 'Measurements received', detail: 'Entered by the customer. Please confirm at the next fitting.', actor: who })
  await pushToStaff('customers', { title: `${who} sent their measurements`, body: 'Check them at the next fitting.', url: `/admin/customers/${r.client_id}`, tag: `meas-${r.id}` })
  res.json({ ok: true, count: Object.keys(c.values).length, warnings: c.warnings.length })
}))

/* ------------------------- ADMIN ------------------------- */
const admin = Router()
admin.get('/measurement-requests', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  let q = db.from('measurement_requests').select('id,token,client_id,order_id,status,unit,note,requested_by_name,expires_at,submitted_at,profile_id,created_at,profiles:client_id(full_name,phone)').order('created_at', { ascending: false }).limit(200)
  if (req.query.client_id) q = q.eq('client_id', req.query.client_id)
  if (req.query.order_id) q = q.eq('order_id', req.query.order_id)
  res.json(must(await q).map(({ profiles: p, ...r }) => ({ ...r, state: M.requestState(r), client: p?.full_name || null, phone: p?.phone || null })))
}))
admin.post('/measurement-requests', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const b = req.body || {}
  if (!b.client_id) return bad(res, 'Choose the customer first.')
  const cl = must(await db.from('profiles').select('id,full_name,phone').eq('id', b.client_id).maybeSingle())
  if (!cl) return bad(res, 'Customer not found', 404)
  const ms = await getSetting('measure')
  const days = Math.min(90, Math.max(1, Number(b.days) || 30))
  // One live link per customer: asking again replaces the old one rather than leaving two floating around.
  await db.from('measurement_requests').update({ status: 'cancelled' }).eq('client_id', cl.id).eq('status', 'pending')
  const row = must(await db.from('measurement_requests').insert({ client_id: cl.id, order_id: b.order_id || null, unit: b.unit === 'cm' ? 'cm' : b.unit === 'in' ? 'in' : ms.unit === 'cm' ? 'cm' : 'in', note: String(b.note || '').trim().slice(0, 300) || null, requested_by_name: req.profile?.full_name || null, expires_at: new Date(Date.now() + days * 864e5).toISOString() }).select().single())
  res.status(201).json({ ...row, client: cl.full_name, phone: cl.phone, path: `/measure/${row.token}` })
}))
admin.patch('/measurement-requests/:id', wrap(async (req, res) => {
  const cur = must(await db.from('measurement_requests').select('id,status').eq('id', req.params.id).maybeSingle())
  if (!cur) return bad(res, 'Not found', 404)
  if (cur.status === 'submitted') return bad(res, 'This one has already been filled in.', 409)
  const patch = req.body?.renew ? { status: 'pending', expires_at: new Date(Date.now() + 30 * 864e5).toISOString() } : req.body?.status === 'cancelled' ? { status: 'cancelled' } : null
  if (!patch) return bad(res, 'Nothing to change')
  res.json(must(await db.from('measurement_requests').update(patch).eq('id', cur.id).select().single()))
}))
export default admin
