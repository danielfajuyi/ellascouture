import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad, pick } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'
import { writeAudit } from '../lib/audit.js'
import { addEvent } from '../lib/inbox.js'
import { sendAgreement } from '../lib/agreements.js'
import { hasAgreements } from '../lib/schema.js'
import * as A from '../lib/agreementCore.js'
import { cleanPolicy } from '../lib/policyCore.js'
import { pushToStaff } from '../lib/push.js'

const NOT_READY = 'Run server/supabase/migration_v7.sql in Supabase first (agreements).'
const SAFE = 'id,kind,order_id,order_code,status,version,title,sent_at,expires_at,responded_at,signer_name,decline_reason,change_request,snapshot,consent_text,created_at'
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 60 })

/* ------------------------- CLIENT (signed-in customer, mounted at /api) ------------------------- */
export const clientAgreements = Router()

// Mark overdue ones as expired (best effort), so lists never show an open agreement that can no longer be answered.
async function lazyExpire(rows) {
  const stale = rows.filter((a) => A.isExpired(a))
  for (const a of stale) { await db.from('agreements').update({ status: 'expired' }).eq('id', a.id).eq('status', 'pending'); a.status = 'expired' }
  return rows
}
const brief = ({ snapshot, ...a }) => ({ ...a, summary: snapshot?.total_ngn ? { total_ngn: snapshot.total_ngn, deposit_ngn: snapshot.deposit_ngn } : null })

clientAgreements.get('/me/agreements', requireAuth, wrap(async (req, res) => {
  if (!(await hasAgreements())) return res.json([])
  const rows = must(await db.from('agreements').select(SAFE).eq('client_id', req.user.id).neq('status', 'superseded').order('created_at', { ascending: false }).limit(100))
  res.json((await lazyExpire(rows)).map(brief))
}))

clientAgreements.get('/agreements/:id', requireAuth, limiter, wrap(async (req, res) => {
  const a = must(await db.from('agreements').select(SAFE + ',snapshot_hash,client_name,name_match').eq('id', req.params.id).eq('client_id', req.user.id).maybeSingle())
  if (!a) return bad(res, 'Not found', 404)
  await lazyExpire([a])
  const o = a.order_id ? (await db.from('orders').select('id,total_ngn,paid_ngn,status').eq('id', a.order_id).maybeSingle()).data : null
  const { snapshot_hash, name_match, client_name, ...out } = a
  res.json({ ...out, verified: A.verifyHash({ snapshot: a.snapshot, snapshot_hash }), fingerprint: snapshot_hash.slice(0, 12), order: o ? { id: o.id, total_ngn: o.total_ngn, paid_ngn: o.paid_ngn, status: o.status } : null, consent_prompt: A.CONSENT[a.kind], needs_name: A.needsName(a.kind), name_on_account: req.profile?.full_name || '' })
}))

clientAgreements.post('/agreements/:id/respond', requireAuth, limiter, wrap(async (req, res) => {
  const a = must(await db.from('agreements').select('*').eq('id', req.params.id).eq('client_id', req.user.id).maybeSingle())
  if (!a) return bad(res, 'Not found', 404)
  const b = req.body || {}
  const v = A.validateResponse({ agreement: a, action: b.action, typed_name: b.typed_name, consent: b.consent, signature_image: b.signature_image, reason: b.reason, expectedName: req.profile?.full_name, ip: req.ip, userAgent: req.headers['user-agent'] })
  if (!v.ok) { if (v.expire) await db.from('agreements').update({ status: 'expired' }).eq('id', a.id).eq('status', 'pending'); return bad(res, v.error, v.status) }
  if (!A.verifyHash(a)) return bad(res, 'This agreement could not be verified. Please contact the studio.', 409)

  const order = a.order_id ? must(await db.from('orders').select('id,order_no,total_ngn,status,client_id,event_date').eq('id', a.order_id).maybeSingle()) : null
  if (v.patch.status === 'agreed' && (a.kind === 'quote' || a.kind === 'contract') && order && Math.round(Number(order.total_ngn) || 0) !== Number(a.snapshot.total_ngn)) {
    await db.from('agreements').update({ status: 'superseded' }).eq('id', a.id).eq('status', 'pending')
    return bad(res, 'The price changed since this was sent. The studio will send you an updated one.', 409)
  }
  // One conditional update: if two taps arrive together, only the first one finds it still pending.
  const { data, error } = await db.from('agreements').update(v.patch).eq('id', a.id).eq('status', 'pending').select(SAFE).maybeSingle()
  if (error) return bad(res, error.message)
  if (!data) return bad(res, 'This was already answered.', 409)

  const who = req.profile?.full_name || 'A customer', label = A.KIND_LABEL[a.kind].toLowerCase()
  const verb = v.patch.status === 'agreed' ? (a.kind === 'contract' ? 'signed' : 'approved') : v.patch.change_request ? 'asked for changes to' : 'declined'
  // Written before we answer: on Vercel the function can be frozen the moment it responds.
  await writeAudit({ actor: { id: req.user.id, full_name: who, role: 'client' }, action: `agreement.${v.patch.status}`, entity: 'agreements', entityId: a.id, summary: `${who} ${verb} the ${label} for ${a.order_code}${v.patch.change_request ? `: “${v.patch.change_request.slice(0, 120)}”` : ''}`, after: { kind: a.kind, status: v.patch.status, fingerprint: a.snapshot_hash.slice(0, 12), name_match: v.patch.name_match }, ip: req.ip })
  if (order) {
    await addEvent(order.id, { kind: 'agreement', title: `${A.KIND_LABEL[a.kind]} ${v.patch.status === 'agreed' ? (a.kind === 'contract' ? 'signed' : 'approved') : v.patch.change_request ? 'needs changes' : 'declined'}`, detail: v.patch.change_request || v.patch.decline_reason || null, actor: who })
    if (v.patch.status === 'agreed' && a.kind === 'quote' && ['requested', 'quoted'].includes(order.status)) await db.from('orders').update({ status: 'pending_payment' }).eq('id', order.id).in('status', ['requested', 'quoted'])
  }
  await pushToStaff('agreements', { title: `${who} ${verb} the ${label}`, body: a.order_code, url: '/admin/quotes', tag: `agr-${a.id}` })
  res.json({ ...brief(data), deposit_ngn: a.snapshot?.deposit_ngn || null })
}))

/* ------------------------- ADMIN (mounted at /api/admin behind the gate) ------------------------- */
const admin = Router()
const ORDER_FOR_AGREEMENT = '*, profiles(id,full_name,phone,walk_in)'

admin.get('/orders/:id/agreements', wrap(async (req, res) => {
  if (!(await hasAgreements())) return bad(res, NOT_READY)
  const [rows, order] = await Promise.all([
    db.from('agreements').select('id,kind,status,version,title,sent_at,expires_at,responded_at,signer_name,decline_reason,change_request,consent_text,snapshot,snapshot_hash,name_match').eq('order_id', req.params.id).order('created_at', { ascending: false }),
    db.from('orders').select('id,total_ngn,event_date,requires_contract').eq('id', req.params.id).maybeSingle(),
  ])
  const list = await lazyExpire(must(rows))
  res.json({ requires_contract: Boolean(order.data?.requires_contract), items: list.map(({ snapshot, snapshot_hash, ...a }) => ({ ...a, verified: A.verifyHash({ snapshot, snapshot_hash }), fingerprint: snapshot_hash.slice(0, 12), changed: order.data ? A.changedSince({ status: a.status, kind: a.kind, snapshot }, order.data) : null, summary: snapshot.total_ngn ? { total_ngn: snapshot.total_ngn, deposit_ngn: snapshot.deposit_ngn } : null })) })
}))

admin.post('/orders/:id/agreements', wrap(async (req, res) => {
  if (!(await hasAgreements())) return bad(res, NOT_READY)
  const o = must(await db.from('orders').select(ORDER_FOR_AGREEMENT).eq('id', req.params.id).maybeSingle())
  if (!o) return bad(res, 'Order not found', 404)
  if (['cancelled', 'completed'].includes(o.status)) return bad(res, 'This order is closed.')
  const row = await sendAgreement({ kind: req.body?.kind, order: o, client: o.profiles, by: req.profile, templateId: req.body?.template_id || null, images: Array.isArray(req.body?.images) ? req.body.images : null, expiresDays: req.body?.expires_days ? Math.min(90, Math.max(1, Number(req.body.expires_days))) : null })
  res.status(201).json({ ...row, walk_in: Boolean(o.profiles?.walk_in) })
}))

admin.get('/agreements', wrap(async (req, res) => {
  if (!(await hasAgreements())) return bad(res, NOT_READY)
  let q = db.from('agreements').select('id,kind,order_id,order_code,client_id,client_name,status,version,title,sent_at,expires_at,responded_at,signer_name,change_request,decline_reason').neq('status', 'superseded').order('created_at', { ascending: false }).limit(300)
  if (req.query.status) q = q.eq('status', req.query.status)
  if (req.query.kind) q = q.eq('kind', req.query.kind)
  res.json(await lazyExpire(must(await q)))
}))

admin.get('/agreements/:id', wrap(async (req, res) => {
  const a = must(await db.from('agreements').select('*').eq('id', req.params.id).maybeSingle())
  if (!a) return bad(res, 'Not found', 404)
  await lazyExpire([a])
  const o = a.order_id ? (await db.from('orders').select('id,total_ngn,event_date').eq('id', a.order_id).maybeSingle()).data : null
  res.json({ ...a, verified: A.verifyHash(a), changed: o ? A.changedSince(a, o) : null })
}))

// Withdraw an agreement that has not been answered yet (a mistake in the price, say). Answered ones are permanent.
admin.post('/agreements/:id/void', wrap(async (req, res) => {
  const { data, error } = await db.from('agreements').update({ status: 'superseded' }).eq('id', req.params.id).eq('status', 'pending').select('id,order_id,kind').maybeSingle()
  if (error) return bad(res, error.message)
  if (!data) return bad(res, 'Only an agreement that is still waiting for an answer can be withdrawn.', 409)
  if (data.order_id) await addEvent(data.order_id, { kind: 'agreement', title: `${A.KIND_LABEL[data.kind]} withdrawn`, detail: String(req.body?.reason || '').slice(0, 200) || null, actor: req.profile?.full_name })
  res.json({ ok: true })
}))

// The client agreed in person or on paper (walk-in customers have no login). The studio vouches for it, and it says so.
admin.post('/agreements/:id/record', wrap(async (req, res) => {
  const a = must(await db.from('agreements').select('*').eq('id', req.params.id).maybeSingle())
  if (!a) return bad(res, 'Not found', 404)
  if (a.status !== 'pending') return bad(res, 'This agreement is no longer open.', 409)
  if (!A.verifyHash(a)) return bad(res, 'This agreement could not be verified.', 409)
  const method = req.body?.method === 'paper' ? 'paper' : 'in_person'
  if (a.kind === 'contract' && String(req.body?.signer_name || '').trim().length < 3) return bad(res, 'Type the name the client signed with.')
  const patch = A.offlineEvidence({ method, note: req.body?.note, staffName: req.profile?.full_name, signerName: req.body?.signer_name, kind: a.kind })
  const { data, error } = await db.from('agreements').update(patch).eq('id', a.id).eq('status', 'pending').select('id,status').maybeSingle()
  if (error) return bad(res, error.message)
  if (!data) return bad(res, 'This was already answered.', 409)
  if (a.order_id) await addEvent(a.order_id, { kind: 'agreement', title: `${A.KIND_LABEL[a.kind]} agreed (${method === 'paper' ? 'on paper' : 'in person'})`, detail: 'Recorded by the studio', actor: req.profile?.full_name })
  res.json({ ok: true })
}))

/* ---- contract templates ---- */
admin.get('/contract-templates', wrap(async (_req, res) => res.json(must(await db.from('contract_templates').select('*').order('created_at')))))
const tplFields = (b) => {
  const out = pick(b, ['name', 'body', 'active', 'is_default'])
  if (out.name !== undefined) out.name = String(out.name).trim().slice(0, 80)
  if (out.body !== undefined) out.body = String(out.body).slice(0, 20000)
  if (b.policy && typeof b.policy === 'object') out.policy = cleanPolicy(b.policy)
  return out
}
admin.post('/contract-templates', wrap(async (req, res) => {
  const f = tplFields(req.body || {})
  if (!f.name || !f.body?.trim()) return bad(res, 'Give the template a name and some text.')
  if (f.is_default) await db.from('contract_templates').update({ is_default: false }).eq('is_default', true)
  res.status(201).json(must(await db.from('contract_templates').insert(f).select().single()))
}))
admin.patch('/contract-templates/:id', wrap(async (req, res) => {
  const cur = must(await db.from('contract_templates').select('*').eq('id', req.params.id).maybeSingle())
  if (!cur) return bad(res, 'Not found', 404)
  const f = tplFields(req.body || {})
  if (f.name === '' || f.body === '') return bad(res, 'The name and text cannot be empty.')
  if (f.body !== undefined || f.policy !== undefined) f.version = (cur.version || 1) + 1 // sent contracts keep their own frozen copy
  if (f.is_default) await db.from('contract_templates').update({ is_default: false }).eq('is_default', true)
  res.json(must(await db.from('contract_templates').update({ ...f, updated_at: new Date().toISOString() }).eq('id', req.params.id).select().single()))
}))
export default admin
