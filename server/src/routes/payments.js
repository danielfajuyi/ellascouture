import { pushToStaff } from '../lib/push.js'
import { writeAudit } from '../lib/audit.js'
import { Router } from 'express'
import crypto from 'crypto'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'
import { siteUrl } from '../lib/site.js'
import { initialize, verify, validSignature, paystackReady } from '../lib/paystack.js'

const r = Router()
const newRef = () => 'ELLA-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase()

// Start a payment for an order (full balance or a deposit) or a gift card. Returns the Paystack checkout URL.
r.post('/payments/initialize', requireAuth, wrap(async (req, res) => {
  if (!paystackReady()) return bad(res, 'Online payment is not set up yet.', 503)
  const { order_id, gift_card_id, amount_ngn } = req.body || {}
  let kind, amount, link
  if (order_id) {
    const o = must(await db.from('orders').select('id,client_id,total_ngn,paid_ngn').eq('id', order_id).maybeSingle())
    if (!o || o.client_id !== req.user.id) return bad(res, 'Order not found', 404)
    if (!(Number(o.total_ngn) > 0)) return bad(res, 'This order has not been priced yet.')
    const due = Number(o.total_ngn) - Number(o.paid_ngn || 0)
    if (due <= 0) return bad(res, 'This order is already paid.')
    amount = amount_ngn ? Number(amount_ngn) : due
    if (!(amount > 0 && amount <= due)) return bad(res, `Enter an amount up to ${due}.`)
    kind = 'order'; link = { order_id: o.id }
  } else if (gift_card_id) {
    const g = must(await db.from('gift_cards').select('id,buyer_id,amount_ngn,status').eq('id', gift_card_id).maybeSingle())
    if (!g || g.buyer_id !== req.user.id) return bad(res, 'Gift card not found', 404)
    if (g.status !== 'pending') return bad(res, 'This gift card is already paid.')
    amount = Number(g.amount_ngn); kind = 'gift_card'; link = { gift_card_id: g.id }
  } else return bad(res, 'Nothing to pay for')

  const reference = newRef()
  must(await db.from('payments').insert({ reference, kind, user_id: req.user.id, amount_ngn: amount, ...link }))
  const data = await initialize({
    email: req.user.email, amount: Math.round(amount * 100), currency: 'NGN', reference,
    callback_url: `${siteUrl(req)}/payment/callback`, metadata: { kind, ...link },
  })
  res.json({ authorization_url: data.authorization_url, reference })
}))

// Ask Paystack what happened, and apply the payment once (safe to call repeatedly).
async function settle(reference) {
  const p = must(await db.from('payments').select('*').eq('reference', reference).maybeSingle())
  if (!p) throw Object.assign(new Error('Payment not found'), { status: 404 })
  if (p.status === 'success') return 'success'
  const tx = await verify(reference)
  if (tx.status === 'success') {
    if (Number(tx.amount) !== Math.round(Number(p.amount_ngn) * 100) || tx.currency !== 'NGN') {
      throw Object.assign(new Error('Amount mismatch'), { status: 400 })
    }
    const { error } = await db.rpc('apply_payment', { p_reference: reference })
    if (error) throw new Error(error.message)
    // Money received: leave a trail (who paid what, via Paystack) for disputes.
    await writeAudit({ actor: { id: p.user_id, name: 'Paystack', role: 'system' }, action: 'payment.paystack', entity: p.kind === 'gift_card' ? 'gift_cards' : 'orders', entityId: p.order_id || p.gift_card_id, summary: `Paystack payment of ₦${Number(p.amount_ngn).toLocaleString('en-NG')} confirmed (${reference})`, after: { reference, amount_ngn: p.amount_ngn, kind: p.kind } })
    await pushToStaff('invoices', { title: 'Payment received', body: `₦${Number(p.amount_ngn).toLocaleString('en-NG')} via Paystack`, url: '/admin/invoices', tag: `pay-${p.id}` })
    return 'success'
  }
  if (['failed', 'abandoned', 'reversed'].includes(tx.status)) await db.from('payments').update({ status: 'failed' }).eq('id', p.id)
  return tx.status
}

r.get('/payments/verify/:reference', requireAuth, wrap(async (req, res) => {
  const p = must(await db.from('payments').select('user_id').eq('reference', req.params.reference).maybeSingle())
  if (!p || (p.user_id !== req.user.id && req.profile?.role !== 'admin')) return bad(res, 'Payment not found', 404)
  res.json({ status: await settle(req.params.reference) })
}))

r.get('/payments/mine', requireAuth, wrap(async (req, res) => {
  res.json(must(await db.from('payments').select('*').eq('user_id', req.user.id).eq('status', 'success').order('paid_at', { ascending: false })))
}))

r.get('/payments/receipt/:reference', requireAuth, wrap(async (req, res) => {
  const p = must(await db.from('payments').select('*, orders(id,type,total_ngn,details,products(name)), gift_cards(code)').eq('reference', req.params.reference).eq('status', 'success').maybeSingle())
  if (!p || (p.user_id !== req.user.id && req.profile?.role !== 'admin')) return bad(res, 'Receipt not found', 404)
  res.json({ ...p, customer: { name: req.profile?.full_name, email: req.user.email } })
}))

// Paystack calls this after a charge. Set the URL in the Paystack dashboard.
export async function webhook(req, res) {
  // With the raw body we can check Paystack's signature. If the platform already parsed the body (Vercel),
  // we skip that check: settle() below always re-confirms the payment with Paystack itself, so a fake call can't mark anything paid.
  const raw = Buffer.isBuffer(req.body)
  if (raw && !validSignature(req.body, req.headers['x-paystack-signature'])) return res.sendStatus(401)
  try {
    const event = raw ? JSON.parse(req.body.toString('utf8')) : req.body
    if (event.event === 'charge.success' && event.data?.reference) await settle(event.data.reference)
    res.sendStatus(200)
  } catch (e) {
    if (e.status === 404) return res.sendStatus(200) // not one of ours
    console.error('Paystack webhook error:', e.message)
    res.sendStatus(500) // Paystack will retry
  }
}

export default r
