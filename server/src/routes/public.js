import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { normalizeSource } from '../lib/analyticsCore.js'
import { hasV9 } from '../lib/schema.js'
import { optionalAuth } from '../middleware/auth.js'
import { buildInvoice } from '../lib/invoice.js'

const r = Router()
const limiter = rateLimit({ windowMs: 60_000, limit: 20 })
const SLOTS = (process.env.BOOKING_SLOTS || '10:00,12:00,14:00,16:00').split(',').map((s) => s.trim())

r.get('/products', wrap(async (req, res) => {
  let q = db.from('products').select('*').order('created_at', { ascending: false })
  if (req.query.category) q = q.eq('category', req.query.category)
  res.json(must(await q))
}))

r.get('/products/:slug', wrap(async (req, res) => {
  const p = must(await db.from('products').select('*').eq('slug', req.params.slug).maybeSingle())
  return p ? res.json(p) : bad(res, 'Product not found', 404)
}))

r.post('/contact', limiter, wrap(async (req, res) => {
  const { name, email, phone, subject, message } = req.body || {}
  if (!message?.trim() || (!email?.trim() && !phone?.trim())) return bad(res, 'Please add a message and an email or phone number')
  const src = (await hasV9()) && req.body?.source ? { source: normalizeSource(req.body.source) } : {}
  must(await db.from('contact_messages').insert({ name, email, phone, subject, message, ...src }))
  res.status(201).json({ ok: true })
}))

r.get('/bookings/slots', wrap(async (req, res) => {
  const date = String(req.query.date || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad(res, 'Invalid date')
  const rows = must(await db.from('bookings').select('slot').eq('date', date).neq('status', 'cancelled'))
  const taken = new Set(rows.map((x) => x.slot))
  res.json(SLOTS.filter((s) => !taken.has(s)))
}))

r.post('/bookings', limiter, optionalAuth, wrap(async (req, res) => {
  const { type, date, slot, name, phone, email, notes } = req.body || {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !SLOTS.includes(slot)) return bad(res, 'Choose a valid date and time')
  if (new Date(`${date}T23:59:59`) < new Date()) return bad(res, 'That date has passed')
  if (!name?.trim() || !(phone?.trim() || email?.trim())) return bad(res, 'Please add your name and a phone or email')
  const src = (await hasV9()) && req.body?.source ? { source: normalizeSource(req.body.source) } : {}
  const { error } = await db.from('bookings').insert({ user_id: req.user?.id ?? null, type, date, slot, name, phone, email, notes, ...src })
  if (error?.code === '23505') return bad(res, 'That time was just taken. Please pick another.', 409)
  if (error) throw Object.assign(new Error(error.message), { status: 400 })
  res.status(201).json({ ok: true })
}))

r.post('/gift-cards/check', limiter, wrap(async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase()
  const g = must(await db.from('gift_cards').select('balance_ngn,status').eq('code', code).eq('status', 'active').maybeSingle())
  return g ? res.json({ balance_ngn: g.balance_ngn }) : bad(res, 'Code not found or not active yet', 404)
}))

// Shared invoice link (no sign-in). The token is long and random, so only people given the link can open it.
r.get('/invoice/:token', limiter, wrap(async (req, res) => {
  const t = String(req.params.token || '')
  if (!/^[a-f0-9]{24,64}$/.test(t)) return bad(res, 'Invoice not found', 404)
  const o = must(await db.from('orders').select('*, profiles(full_name, phone), products(name)').eq('share_token', t).maybeSingle())
  if (!o || !(Number(o.total_ngn) > 0)) return bad(res, 'Invoice not found', 404)
  res.json(await buildInvoice(o))
}))

export default r
