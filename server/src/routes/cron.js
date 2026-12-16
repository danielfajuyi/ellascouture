import { Router } from 'express'
import { db } from '../lib/db.js'
import { wrap, bad } from '../lib/util.js'
import { notifyPhone, autoMode } from '../lib/notify.js'
import { runBackup } from '../lib/backup.js'
import { writeAudit } from '../lib/audit.js'

const r = Router()

// Daily job (see vercel.json "crons"): reminds clients of tomorrow's appointments.
// Vercel calls this with "Authorization: Bearer <CRON_SECRET>".
r.get('/reminders', wrap(async (req, res) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return bad(res, 'CRON_SECRET is not set', 503)
  if (req.headers.authorization !== `Bearer ${secret}`) return bad(res, 'Unauthorized', 401)
  if (autoMode() === 'off') return res.json({ skipped: 'AUTO_NOTIFY is off' })

  const tomorrow = new Date(Date.now() + 24 * 3600e3).toISOString().slice(0, 10)
  const { data, error } = await db.from('bookings').select('*').eq('date', tomorrow).in('status', ['booked', 'confirmed']).eq('reminder_sent', false)
  if (error) return bad(res, error.message)
  let sent = 0
  for (const b of data || []) {
    if (!b.phone) continue
    const text = `Hello ${b.name || ''}, a reminder of your ${b.type || 'appointment'} at Ella’s Couture tomorrow at ${b.slot}.`
    const out = await notifyPhone(b.phone, { text, template: process.env.WHATSAPP_REMINDER_TEMPLATE, params: [b.name || 'there', b.date, b.slot] })
    if (out.status === 'sent') { sent++; await db.from('bookings').update({ reminder_sent: true }).eq('id', b.id) }
  }
  res.json({ date: tomorrow, checked: data?.length || 0, sent })
}))

// Weekly backup (see vercel.json "crons"). Same secret as the reminders job.
r.get('/backup', wrap(async (req, res) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return bad(res, 'CRON_SECRET is not set', 503)
  if (req.headers.authorization !== `Bearer ${secret}`) return bad(res, 'Unauthorized', 401)
  try {
    const run = await runBackup({ kind: 'scheduled' })
    await writeAudit({ actor: { id: null, full_name: 'Scheduled backup', role: 'system' }, action: 'backup.scheduled', entity: 'backup_runs', entityId: run.id, summary: `Weekly backup saved (${run.rows} rows, ${Math.round(run.bytes / 1024)} KB)` })
    res.json({ ok: true, rows: run.rows, bytes: run.bytes })
  } catch (e) { bad(res, e.message, 500) }
}))

export default r
