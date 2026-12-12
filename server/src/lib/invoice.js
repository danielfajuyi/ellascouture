import { db } from './db.js'
import { must } from './util.js'
import { getSetting } from './settings.js'

export const orderCode = (o) => (o.order_no ? `ORD-${String(o.order_no).padStart(4, '0')}` : String(o.id).slice(0, 8))

// Line items for an order. Older orders have none, so we derive one from the product or the custom details.
export function itemsOf(o) {
  const items = Array.isArray(o.items) ? o.items.filter((i) => i && i.name) : []
  if (items.length) return items.map((i) => ({ ...i, qty: Number(i.qty) || 1, price: Number(i.price) || 0 }))
  const name = o.products?.name || (o.details?.silhouette ? `${o.details.silhouette} · ${o.details.fabric || 'Custom'}` : o.type === 'custom' ? 'Custom piece' : 'Order')
  return [{ name, qty: 1, price: Number(o.total_ngn) || 0, fabric: o.details?.fabric, notes: o.details?.notes }]
}

// One invoice document, used by the admin, the client dashboard and the public share link.
export async function buildInvoice(order) {
  const [business, inv] = await Promise.all([getSetting('business'), getSetting('invoice')])
  const total = Number(order.total_ngn) || 0, paid = Number(order.paid_ngn) || 0
  const pays = must(await db.from('payments').select('reference,amount_ngn,paid_at,method').eq('order_id', order.id).eq('status', 'success').order('paid_at'))
  const vatOn = process.env.VAT_ENABLED === 'true', vatRate = Number(process.env.VAT_RATE_PERCENT || 7.5)
  const vat = vatOn ? Math.round((total * vatRate) / (100 + vatRate)) : 0
  return {
    number: `${inv.prefix || 'EC'}-${String(order.order_no || 0).padStart(4, '0')}`,
    order_code: orderCode(order), issued_on: String(order.created_at || '').slice(0, 10), due_on: order.due_date || null,
    status: total > 0 && paid >= total ? 'paid' : paid > 0 ? 'part' : 'unpaid',
    // a second currency, shown for reference at the rate saved on this invoice (payment stays in naira)
    currency: order.inv_currency && order.inv_currency !== 'NGN' && Number(order.inv_rate) > 0 ? { code: order.inv_currency, rate: Number(order.inv_rate), rate_on: order.inv_rate_on || null } : null,
    lang: order.inv_lang || 'en',
    business, terms: inv.terms, footer_note: inv.footer_note,
    bank: inv.account_number ? { bank_name: inv.bank_name, account_name: inv.account_name, account_number: inv.account_number } : null,
    customer: { name: order.profiles?.full_name || 'Customer', phone: order.profiles?.phone || '' },
    items: itemsOf(order), total, paid, balance: Math.max(0, total - paid),
    vat: vatOn ? { rate: vatRate, amount: vat } : null,
    payments: pays,
  }
}

const n = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
// Sanitise line items coming from the admin form.
export const cleanItems = (items) => (Array.isArray(items) ? items : []).filter((i) => i?.name?.trim()).slice(0, 30)
  .map((i) => ({ name: String(i.name).trim(), qty: Math.max(1, n(i.qty, 1)), price: Math.max(0, n(i.price)), fabric: i.fabric || '', colour: i.colour || '', source: i.source || '', notes: i.notes || '' }))
