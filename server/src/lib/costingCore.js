// Production costing and profit per order. PURE (no database).
// The ledger already holds every cost tied to an order: materials (booked when the order is confirmed),
// labour (booked when a task is ticked off) and anything added by hand. Costing is a report over those entries.
export const COST_CATEGORIES = ['Materials', 'Labour', 'Outsourced work', 'Packaging', 'Delivery', 'Other']
export const DEFAULT_TARGET_MARGIN = 35 // percent

const norm = (c) => (/^labou?r$/i.test(String(c || '').trim()) ? 'Labour' : String(c || '').trim() || 'Other')
// VAT contained in a VAT-inclusive price
export const vatIn = (gross, rate) => Math.round((Number(gross || 0) * rate) / (100 + rate))

export function costOrder({ order, costs = [], vat = { enabled: false, rate: 7.5 }, targetMargin = DEFAULT_TARGET_MARGIN }) {
  const total = Number(order.total_ngn || 0), collected = Number(order.paid_ngn || 0)
  const vatAmount = vat.enabled && total > 0 ? vatIn(total, vat.rate) : 0
  const revenue = total - vatAmount // VAT is collected for the tax office, so it is not the studio's income
  const byCategory = {}
  for (const c of costs) byCategory[norm(c.category)] = (byCategory[norm(c.category)] || 0) + Number(c.amount_ngn || 0)
  const cost = Object.values(byCategory).reduce((s, v) => s + v, 0)
  const profit = revenue - cost
  const margin = revenue > 0 && cost > 0 ? (profit / revenue) * 100 : null
  let state = 'healthy'
  if (!(total > 0)) state = 'unpriced'
  else if (cost === 0) state = 'no_costs'
  else if (margin < targetMargin) state = margin < 0 ? 'loss' : 'low'
  // the lowest price that would still hit the target margin, given the costs recorded so far
  const minPrice = cost > 0 && targetMargin < 100 ? Math.ceil(cost / (1 - targetMargin / 100)) : null
  const minPriceGross = minPrice != null && vat.enabled ? Math.ceil(minPrice * (1 + vat.rate / 100)) : minPrice
  return { total, collected, vat: vatAmount, revenue, cost, byCategory, profit, margin: margin == null ? null : Math.round(margin * 10) / 10, state, targetMargin, minPrice: minPriceGross }
}

export function rollup(rows) {
  const priced = rows.filter((r) => r.state !== 'unpriced')
  const withCosts = priced.filter((r) => r.state !== 'no_costs')
  const revenue = withCosts.reduce((s, r) => s + r.revenue, 0), cost = withCosts.reduce((s, r) => s + r.cost, 0)
  const byCategory = {}
  for (const r of withCosts) for (const [k, v] of Object.entries(r.byCategory)) byCategory[k] = (byCategory[k] || 0) + v
  return {
    orders: priced.length, costed: withCosts.length, noCosts: priced.filter((r) => r.state === 'no_costs').length,
    low: withCosts.filter((r) => r.state === 'low' || r.state === 'loss').length, loss: withCosts.filter((r) => r.state === 'loss').length,
    revenue, cost, profit: revenue - cost, margin: revenue > 0 ? Math.round(((revenue - cost) / revenue) * 1000) / 10 : null,
    byCategory: Object.entries(byCategory).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
  }
}
