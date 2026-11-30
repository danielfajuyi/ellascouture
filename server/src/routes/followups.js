import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { siteUrl } from '../lib/site.js'
import { getSetting } from '../lib/settings.js'
import { KINDS, computeFollowups } from '../lib/followupsCore.js'

// Mounted at /api/admin (behind the gate). Who may use it: see lib/rules.js.
const r = Router()
const TZ = 'Africa/Lagos'
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const ORDER_COLS = 'id,order_no,status,stage,total_ngn,paid_ngn,due_date,created_at,delivered_on,archived,items,details,share_token,client_id,profiles(full_name,phone),products(name)'

let cache = { at: 0, data: null }
export const clearFollowupCache = () => { cache = { at: 0, data: null } }

export async function buildFollowups(req) {
  if (cache.data && Date.now() - cache.at < 20_000) return cache.data
  const today = todayStr(), since = new Date(Date.now() - 420 * 864e5).toISOString()
  const [o, b, p, pay, lg, ev, templates, settings, business] = await Promise.all([
    db.from('orders').select(ORDER_COLS).neq('status', 'cancelled').limit(2000),
    db.from('bookings').select('*').gte('date', today).neq('status', 'cancelled').limit(500),
    db.from('profiles').select('id,full_name,phone,birthday').not('birthday', 'is', null),
    db.from('payments').select('order_id,created_at,amount_ngn').eq('status', 'pending').eq('kind', 'order').gte('created_at', new Date(Date.now() - 5 * 864e5).toISOString()),
    db.from('followup_log').select('id,kind,ref,channel,created_at,snoozed_until,sent_by_name').gte('created_at', since).order('created_at', { ascending: false }).limit(5000),
    db.from('order_events').select('order_id,created_at').in('kind', ['quote']).order('created_at'),
    getSetting('messages'), getSetting('followups'), getSetting('business'),
  ])
  if (lg.error) throw Object.assign(new Error(/followup_log/.test(lg.error.message) ? 'Run server/supabase/migration_v5.sql in Supabase first.' : lg.error.message), { status: 400 })
  const quotedAt = {}
  for (const e of ev.data || []) quotedAt[e.order_id] = e.created_at // latest quote event wins (ordered ascending)
  const data = {
    ...computeFollowups({
      nowMs: Date.now(), today, orders: must(o), bookings: b.data || [], birthdays: p.data || [], pendingPayments: pay.data || [],
      quotedAt, log: lg.data || [], templates, settings, site: siteUrl(req), business: business.name,
    }),
    generated_at: new Date().toISOString(),
  }
  cache = { at: Date.now(), data }
  return data
}

r.get('/followups', wrap(async (req, res) => { res.json(await buildFollowups(req)) }))

// "I sent it": records who sent which message through which channel.
r.post('/followups/log', wrap(async (req, res) => {
  const { kind, ref, channel, message, client_id, order_id } = req.body || {}
  if (!KINDS.includes(kind) || !ref) return bad(res, 'Unknown follow-up')
  if (!['whatsapp', 'sms', 'call', 'manual'].includes(channel)) return bad(res, 'Unknown channel')
  const row = must(await db.from('followup_log').insert({ kind, ref: String(ref), channel, message: String(message || '').slice(0, 1500) || null, client_id: client_id || null, order_id: order_id || null, sent_by: req.profile.id === '00000000-0000-0000-0000-000000000001' ? null : req.profile.id, sent_by_name: req.profile.full_name }).select().single())
  clearFollowupCache()
  res.status(201).json(row)
}))

r.post('/followups/snooze', wrap(async (req, res) => {
  const { kind, ref, days, client_id, order_id } = req.body || {}
  if (!KINDS.includes(kind) || !ref) return bad(res, 'Unknown follow-up')
  const d = Math.min(Math.max(Number(days) || 1, 1), 60)
  const row = must(await db.from('followup_log').insert({ kind, ref: String(ref), channel: 'snooze', client_id: client_id || null, order_id: order_id || null, snoozed_until: new Date(Date.now() + d * 864e5).toISOString(), sent_by_name: req.profile.full_name }).select().single())
  clearFollowupCache()
  res.status(201).json(row)
}))

// Undo a mistaken "sent" or snooze. Owners can undo anyone's; others only their own.
r.delete('/followups/log/:id', wrap(async (req, res) => {
  const row = must(await db.from('followup_log').select('id,sent_by').eq('id', req.params.id).maybeSingle())
  if (!row) return bad(res, 'Not found', 404)
  if (req.staff !== 'owner' && row.sent_by !== req.profile.id) return bad(res, 'You can only undo your own entries.', 403)
  must(await db.from('followup_log').delete().eq('id', req.params.id))
  clearFollowupCache()
  res.json({ ok: true })
}))

// Contact history for one customer (shown on their profile).
r.get('/followups/history', wrap(async (req, res) => {
  if (!req.query.client_id) return bad(res, 'client_id is required')
  const { data, error } = await db.from('followup_log').select('id,kind,channel,message,created_at,sent_by_name').eq('client_id', req.query.client_id).neq('channel', 'snooze').order('created_at', { ascending: false }).limit(30)
  if (error) return bad(res, error.message)
  res.json(data || [])
}))

export default r
