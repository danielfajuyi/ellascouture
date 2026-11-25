import { STAGES } from './constants'
import { daysFrom } from './format'

export const orderNo = (o) => (o?.order_no ? `ORD-${String(o.order_no).padStart(4, '0')}` : String(o?.id || '').slice(0, 8))
export const isActive = (o) => !o.archived && !['completed', 'cancelled'].includes(o.status)
export const isClosed = (o) => !isActive(o)
export const stageIndex = (s) => Math.max(0, STAGES.indexOf(s))
export const progressOf = (o) => (o.status === 'completed' ? 100 : Math.round((stageIndex(o.stage) / (STAGES.length - 1)) * 100))

export function orderTitle(o) {
  const it = Array.isArray(o.items) ? o.items.filter((i) => i?.name) : []
  if (it.length) return it.length > 1 ? `${it[0].name} + ${it.length - 1} more` : it[0].name
  return o.products?.name || (o.details?.silhouette ? `${o.details.silhouette}${o.details.fabric ? ' · ' + o.details.fabric : ''}` : o.type === 'custom' ? 'Custom piece' : 'Order')
}
export const balance = (o) => Math.max(0, Number(o.total_ngn || 0) - Number(o.paid_ngn || 0))

// Payment state → chip
export function payState(o) {
  const t = Number(o.total_ngn || 0), p = Number(o.paid_ngn || 0)
  if (!(t > 0)) return { k: 'unpriced', label: 'Awaiting quote', tone: 't-gold' }
  if (p >= t) return { k: 'paid', label: 'Paid', tone: 't-sage' }
  if (p > 0) return { k: 'part', label: 'Part-paid', tone: 't-amber' }
  return { k: 'unpaid', label: 'Unpaid', tone: 't-rose' }
}
export function statusChip(o) {
  if (o.status === 'cancelled') return { label: 'Cancelled', tone: 't-mute' }
  if (o.status === 'completed') return { label: 'Delivered', tone: 't-sage' }
  if (o.status === 'requested') return { label: 'New request', tone: 't-gold' }
  if (o.stage === 'Ready') return { label: 'Ready', tone: 't-sage' }
  if (o.stage === 'Fitting phase') return { label: 'Fitting', tone: 't-plum' }
  if (['Pattern drafting', 'Sewing', 'Finishing'].includes(o.stage)) return { label: 'In progress', tone: 't-sky' }
  return { label: 'Pending', tone: 't-amber' }
}
export function dueInfo(o) {
  if (!o.due_date || !isActive(o)) return null
  const d = daysFrom(o.due_date)
  if (d < 0) return { label: `${-d}d overdue`, tone: 't-rose' }
  if (d === 0) return { label: 'Due today', tone: 't-rose' }
  if (d <= 7) return { label: `${d} day${d > 1 ? 's' : ''} left`, tone: 't-amber' }
  return { label: `${d} days left`, tone: 't-sage' }
}
export const lineItems = (o) => {
  const it = Array.isArray(o.items) ? o.items.filter((i) => i?.name) : []
  return it.length ? it : [{ name: orderTitle(o), qty: 1, price: Number(o.total_ngn || 0) }]
}
