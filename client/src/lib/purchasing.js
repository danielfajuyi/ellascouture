// Vendors and purchase orders. PURE (no database).
export const OPEN_STATUSES = ['draft', 'sent', 'partial']
const r2 = (n) => Math.round(n * 100) / 100
export const poCode = (po) => `PO-${String(po.po_no || 0).padStart(4, '0')}`

export function poTotals(items = [], paid = 0) {
  const ordered = items.reduce((s, i) => s + Number(i.qty) * Number(i.unit_cost_ngn || 0), 0)
  const received = items.reduce((s, i) => s + Number(i.received_qty || 0) * Number(i.unit_cost_ngn || 0), 0)
  const done = items.length > 0 && items.every((i) => Number(i.received_qty || 0) >= Number(i.qty))
  const any = items.some((i) => Number(i.received_qty || 0) > 0)
  return {
    ordered: r2(ordered), received: r2(received), paid: Number(paid || 0),
    balance: r2(Math.max(0, ordered - paid)),                    // still to pay on the whole order
    owed: r2(Math.max(0, received - paid)),                      // owed now, for goods already received
    fullyReceived: done, partlyReceived: any && !done,
  }
}

// How much to reorder: the material's own reorder quantity, else enough to get back to twice the reorder level.
export function suggestQty(m) {
  if (Number(m.reorder_qty) > 0) return Number(m.reorder_qty)
  const level = Number(m.reorder_level || 0), stock = Number(m.stock || 0)
  return Math.max(1, Math.ceil((Math.max(level * 2 - stock, level)) * 10) / 10)
}
export const isLow = (m) => Number(m.stock) <= Number(m.reorder_level)

// Low-stock materials that are NOT already on an open purchase order, grouped by their usual vendor.
export function planReorders({ materials, openItems = [] }) {
  const onOrder = new Set(openItems.filter((i) => Number(i.received_qty || 0) < Number(i.qty)).map((i) => i.material_id))
  const groups = new Map()
  for (const m of materials.filter(isLow)) {
    if (onOrder.has(m.id)) continue
    const k = m.vendor_id || 'none'
    if (!groups.has(k)) groups.set(k, { vendor_id: m.vendor_id || null, items: [] })
    groups.get(k).items.push({ material_id: m.id, description: m.name, unit: m.unit, qty: suggestQty(m), unit_cost_ngn: Number(m.unit_cost_ngn || 0) })
  }
  return [...groups.values()]
}

// The text sent to a supplier (the studio sends it itself from WhatsApp, SMS or email).
export function poMessage({ po, vendor, items, business = 'Ella’s Couture' }) {
  const t = poTotals(items), money = (n) => `₦${Number(n).toLocaleString('en-NG')}`
  const lines = items.map((i) => `• ${i.qty} ${i.unit || ''} ${i.description}${Number(i.unit_cost_ngn) > 0 ? ` @ ${money(i.unit_cost_ngn)}` : ''}`.replace(/\s+/g, ' '))
  return [`Hello ${vendor?.contact_name || vendor?.name || ''}, this is ${business}.`.replace('Hello ,', 'Hello,'), `Please confirm availability and price for ${poCode(po)}:`, ...lines,
    t.ordered > 0 ? `Estimated total: ${money(t.ordered)}` : null, po.expected_on ? `Needed by: ${po.expected_on}` : null, 'Thank you!'].filter(Boolean).join('\n')
}
