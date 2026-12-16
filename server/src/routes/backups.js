import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { writeAudit } from '../lib/audit.js'
import { ready } from '../lib/schema.js'
import { backupStatus, verifyArchive } from '../lib/exportCore.js'
import { runBackup, signedUrl, downloadBackup } from '../lib/backup.js'

const NOT_READY = 'Run server/supabase/migration_v9.sql in Supabase first (backups).'
const hasTable = () => ready('backup_runs', 'backup_runs', 'id')
const PUBLIC = 'id,kind,status,bytes,rows,tables,sha256,error,created_by_name,created_at,finished_at'
const admin = Router()

admin.get('/backups', wrap(async (_req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const runs = must(await db.from('backup_runs').select(PUBLIC).order('created_at', { ascending: false }).limit(25))
  res.json({ status: backupStatus(runs), runs })
}))

admin.post('/backups', wrap(async (req, res) => {
  if (!(await hasTable())) return bad(res, NOT_READY)
  const busy = await db.from('backup_runs').select('id').eq('status', 'running').gte('created_at', new Date(Date.now() - 10 * 60_000).toISOString()).limit(1)
  if (busy.data?.length) return bad(res, 'A backup is already running. Give it a minute.', 409)
  try { res.status(201).json(await runBackup({ kind: 'manual', by: req.profile })) } catch (e) { bad(res, e.message, 500) }
}))

const find = async (id) => must(await db.from('backup_runs').select('id,status,path,sha256,created_at').eq('id', id).maybeSingle())
// A short-lived private link straight to the file (it can be large, so it never passes through the server).
admin.get('/backups/:id/download', wrap(async (req, res) => {
  const r = await find(req.params.id)
  if (!r || r.status !== 'ok' || !r.path) return bad(res, 'That backup is not available.', 404)
  await writeAudit({ actor: req.profile ? { id: req.profile.id, full_name: req.profile.full_name, role: req.staff } : null, action: 'backup.download', entity: 'backup_runs', entityId: r.id, summary: `Downloaded the backup from ${r.created_at.slice(0, 10)}`, ip: req.ip })
  res.json({ url: await signedUrl(r.path, 120) })
}))
// Re-read the stored file and check every checksum and row count: proves the backup is not damaged.
admin.get('/backups/:id/verify', wrap(async (req, res) => {
  const r = await find(req.params.id)
  if (!r || r.status !== 'ok' || !r.path) return bad(res, 'That backup is not available.', 404)
  const buf = await downloadBackup(r.path), v = verifyArchive(buf)
  res.json({ ...v, fileMatches: v.ok && (await import('../lib/exportCore.js')).sha256(buf) === r.sha256 })
}))

// One customer's data in one file (for when someone asks what you hold about them). Owner only, and recorded.
admin.get('/clients/:id/export', wrap(async (req, res) => {
  const id = req.params.id, one = async (t, col = 'client_id') => (await db.from(t).select('*').eq(col, id).limit(2000)).data || []
  const profile = must(await db.from('profiles').select('*').eq('id', id).maybeSingle())
  if (!profile) return bad(res, 'Customer not found', 404)
  const orders = await one('orders'), orderIds = orders.map((o) => o.id)
  const byOrder = async (t) => (orderIds.length ? (await db.from(t).select('*').in('order_id', orderIds).limit(5000)).data || [] : [])
  const [payments, events, media, pins, agreements, reviews, bookings, measures, quotes] = await Promise.all([byOrder('payments'), byOrder('order_events'), byOrder('fitting_media'), byOrder('mood_pins'), one('agreements'), one('reviews'), one('bookings', 'user_id'), one('measurement_profiles'), one('quote_requests')])
  const strip = (rows) => rows.map(({ share_token, token, ...r }) => r)
  await writeAudit({ actor: req.profile ? { id: req.profile.id, full_name: req.profile.full_name, role: req.staff } : null, action: 'client.export', entity: 'profiles', entityId: id, summary: `Exported all data held about ${profile.full_name || 'a customer'}`, ip: req.ip })
  res.set('Content-Disposition', `attachment; filename="customer-${id.slice(0, 8)}.json"`)
  res.json({ exported_at: new Date().toISOString(), profile, orders: strip(orders), payments, order_events: events, fitting_media: media, moodboard_pins: pins, agreements, reviews: strip(reviews), bookings, measurements: measures, quote_requests: strip(quotes) })
}))
export default admin
