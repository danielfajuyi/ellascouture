import test from 'node:test'
import assert from 'node:assert/strict'
import { costOrder, rollup, vatIn } from '../src/lib/costingCore.js'
import { buildTaxReport, periodRange } from '../src/lib/taxCore.js'
import { poTotals, suggestQty, planReorders, poMessage, poCode } from '../src/lib/purchasingCore.js'
import { cleanInvoiceOptions, convert } from '../src/lib/invoiceOptions.js'

/* ------------------------------ costing ------------------------------ */
const order = (o = {}) => ({ total_ngn: 350000, paid_ngn: 175000, ...o })
const cost = (category, amount) => ({ category, amount_ngn: amount })

test('profit and margin: materials + labour against the price', () => {
  const r = costOrder({ order: order(), costs: [cost('Materials', 120000), cost('Labor', 60000)] })
  assert.equal(r.cost, 180000); assert.equal(r.profit, 170000); assert.equal(r.margin, 48.6)
  assert.deepEqual(r.byCategory, { Materials: 120000, Labour: 60000 }) // "Labor" and "Labour" are one category
  assert.equal(r.state, 'healthy')
})
test('with VAT on, margin is measured on the price WITHOUT VAT (VAT is not the studio\'s money)', () => {
  const r = costOrder({ order: order(), costs: [cost('Materials', 120000), cost('Labour', 60000)], vat: { enabled: true, rate: 7.5 } })
  assert.equal(r.vat, vatIn(350000, 7.5)); assert.equal(r.vat, 24419)
  assert.equal(r.revenue, 350000 - 24419); assert.equal(r.profit, 350000 - 24419 - 180000)
  assert.ok(r.margin < 48.6)
})
test('states: unpriced, no costs yet, low, loss, healthy', () => {
  assert.equal(costOrder({ order: { total_ngn: null }, costs: [] }).state, 'unpriced')
  assert.equal(costOrder({ order: order(), costs: [] }).state, 'no_costs')
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 250000)] }).state, 'low')   // 28.6% < 35%
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 400000)] }).state, 'loss')
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 100000)] }).state, 'healthy')
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 250000)], targetMargin: 20 }).state, 'healthy') // target is adjustable
})
test('minimum price that still reaches the target margin', () => {
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 180000)] }).minPrice, Math.ceil(180000 / 0.65))
  assert.equal(costOrder({ order: order(), costs: [cost('Materials', 180000)], vat: { enabled: true, rate: 7.5 } }).minPrice, Math.ceil(Math.ceil(180000 / 0.65) * 1.075))
  assert.equal(costOrder({ order: order(), costs: [] }).minPrice, null)
})
test('rollup ignores unpriced and not-yet-costed orders so averages are not dragged down', () => {
  const rows = [costOrder({ order: order(), costs: [cost('Materials', 100000)] }), costOrder({ order: order(), costs: [] }), costOrder({ order: { total_ngn: null }, costs: [] }), costOrder({ order: order(), costs: [cost('Materials', 400000)] })]
  const r = rollup(rows)
  assert.equal(r.orders, 3); assert.equal(r.costed, 2); assert.equal(r.noCosts, 1); assert.equal(r.loss, 1)
  assert.equal(r.revenue, 700000); assert.equal(r.cost, 500000); assert.equal(r.profit, 200000); assert.equal(r.margin, 28.6)
})

/* ------------------------------ tax / VAT ------------------------------ */
const tx = (type, category, amount, date, extra = {}) => ({ id: `${type}${amount}${date}`, type, category, amount_ngn: amount, occurred_on: date, ...extra })
const VAT = { enabled: true, rate: 7.5 }
test('VAT report: output VAT on taxable sales, gift cards excluded, input VAT netted off', () => {
  const t = [tx('income', 'Order payment', 1000000, '2026-11-05'), tx('income', 'Gift card', 100000, '2026-11-06'), tx('expense', 'Materials', 200000, '2026-11-07', { vat_ngn: 14000, receipt_url: 'x' }), tx('expense', 'Rent', 100000, '2026-11-08')]
  const r = buildTaxReport({ transactions: t, from: '2026-11-01', to: '2026-11-30', vat: VAT })
  assert.equal(r.grossIncome, 1100000); assert.equal(r.exemptIncome, 100000); assert.equal(r.vatableIncome, 1000000)
  assert.equal(r.outputVat, Math.round(1000000 * 7.5 / 107.5)) // 69767
  assert.equal(r.inputVat, 14000); assert.equal(r.vatPayable, 69767 - 14000)
  assert.equal(r.netSales, 1100000 - 69767); assert.equal(r.totalExpenses, 300000)
  assert.equal(r.profitBeforeTax, 1100000 - 69767 - (300000 - 14000))
})
test('VAT switched off: no VAT is invented', () => {
  const r = buildTaxReport({ transactions: [tx('income', 'Order payment', 500000, '2026-11-05'), tx('expense', 'Rent', 100000, '2026-11-08', { vat_ngn: 5000 })], from: '2026-11-01', to: '2026-11-30', vat: { enabled: false, rate: 7.5 } })
  assert.equal(r.outputVat, 0); assert.equal(r.inputVat, 0); assert.equal(r.vatPayable, 0); assert.equal(r.profitBeforeTax, 400000)
})
test('only the chosen period counts; months are listed one by one', () => {
  const t = [tx('income', 'Order payment', 100000, '2026-09-30'), tx('income', 'Order payment', 215000, '2026-10-15'), tx('income', 'Order payment', 107500, '2026-11-02'), tx('income', 'Order payment', 999999, '2026-12-01')]
  const r = buildTaxReport({ transactions: t, from: '2026-10-01', to: '2026-11-30', vat: VAT })
  assert.equal(r.grossIncome, 322500); assert.deepEqual(r.months.map((m) => m.key), ['2026-10', '2026-11'])
  assert.deepEqual(r.months.map((m) => m.outputVat), [15000, 7500]); assert.equal(r.months[1].label, 'Nov 2026')
})
test('receipts: manual expenses over the limit need one; auto-booked costs and small items do not', () => {
  const t = [tx('expense', 'Rent', 250000, '2026-11-02'), tx('expense', 'Transport', 3000, '2026-11-03'), tx('expense', 'Materials', 90000, '2026-11-04', { reference: 'mat:abc' }), tx('expense', 'Labor', 20000, '2026-11-05', { reference: 'task:t1' }), tx('expense', 'Marketing', 40000, '2026-11-06', { receipt_url: 'https://r/1.jpg' }), tx('expense', 'Utilities', 18000, '2026-11-07')]
  const r = buildTaxReport({ transactions: t, from: '2026-11-01', to: '2026-11-30', vat: VAT })
  assert.deepEqual(r.missingReceipts.map((x) => x.category), ['Rent', 'Utilities']) // biggest first
  assert.deepEqual(r.receipts, { required: 3, missing: 2, threshold: 5000 })
})
test('period presets', () => {
  assert.deepEqual(periodRange('month', '2026-11-30'), ['2026-11-01', '2026-11-30'])
  assert.deepEqual(periodRange('month', '2028-02-10'), ['2028-02-01', '2028-02-29'])   // leap year
  assert.deepEqual(periodRange('last', '2026-01-15'), ['2025-12-01', '2025-12-31'])
  assert.deepEqual(periodRange('quarter', '2026-11-30'), ['2026-10-01', '2026-12-31'])
  assert.deepEqual(periodRange('year', '2026-11-30'), ['2026-01-01', '2026-12-31'])
})

/* ------------------------------ purchasing ------------------------------ */
test('purchase order totals: ordered, received, owed now, balance', () => {
  const items = [{ qty: 10, unit_cost_ngn: 18000, received_qty: 4 }, { qty: 2, unit_cost_ngn: 2500, received_qty: 0 }]
  const t = poTotals(items, 50000)
  assert.equal(t.ordered, 185000); assert.equal(t.received, 72000); assert.equal(t.owed, 22000); assert.equal(t.balance, 135000)
  assert.equal(t.partlyReceived, true); assert.equal(t.fullyReceived, false)
  assert.equal(poTotals([{ qty: 1, unit_cost_ngn: 10, received_qty: 1 }], 10).fullyReceived, true)
  assert.equal(poTotals([{ qty: 1, unit_cost_ngn: 10, received_qty: 1 }], 99).owed, 0) // never negative
})
test('reorder quantity: own setting first, otherwise back up to twice the reorder level', () => {
  assert.equal(suggestQty({ reorder_qty: 25, reorder_level: 10, stock: 4 }), 25)
  assert.equal(suggestQty({ reorder_qty: 0, reorder_level: 10, stock: 4 }), 16)
  assert.equal(suggestQty({ reorder_qty: 0, reorder_level: 0, stock: 0 }), 1)
})
test('reorder plan: low stock only, grouped by vendor, skipping what is already on order', () => {
  const m = [{ id: 'a', name: 'French lace', unit: 'yards', stock: 4, reorder_level: 10, vendor_id: 'v1', unit_cost_ngn: 18000 }, { id: 'b', name: 'Gold thread', unit: 'spools', stock: 2, reorder_level: 6, vendor_id: 'v1', unit_cost_ngn: 2500 },
    { id: 'c', name: 'Zips', unit: 'pcs', stock: 5, reorder_level: 20, vendor_id: null, unit_cost_ngn: 400 }, { id: 'd', name: 'Satin', unit: 'yards', stock: 50, reorder_level: 10, vendor_id: 'v2' }]
  const plan = planReorders({ materials: m })
  assert.equal(plan.length, 2); assert.deepEqual(plan.find((g) => g.vendor_id === 'v1').items.map((i) => i.description), ['French lace', 'Gold thread']); assert.equal(plan.find((g) => g.vendor_id === null).items.length, 1)
  const skip = planReorders({ materials: m, openItems: [{ material_id: 'a', qty: 16, received_qty: 0 }, { material_id: 'b', qty: 8, received_qty: 8 }] })
  assert.deepEqual(skip.flatMap((g) => g.items.map((i) => i.description)).sort(), ['Gold thread', 'Zips']) // 'a' is on order; 'b' arrived but is still low, so it can be reordered
})
test('message to a supplier lists the items and the total', () => {
  const txt = poMessage({ po: { po_no: 7, expected_on: '2026-12-05' }, vendor: { contact_name: 'Mr Ade', name: 'Balogun Textiles' }, items: [{ qty: 16, unit: 'yards', description: 'French lace', unit_cost_ngn: 18000 }] })
  assert.match(txt, /^Hello Mr Ade/); assert.match(txt, /PO-0007/); assert.match(txt, /• 16 yards French lace @ ₦18,000/); assert.match(txt, /₦288,000/); assert.match(txt, /2026-12-05/); assert.equal(poCode({ po_no: 12 }), 'PO-0012')
})

/* ------------------------------ invoice options ------------------------------ */
test('invoice currency/language options are validated', () => {
  assert.deepEqual(cleanInvoiceOptions({ inv_lang: 'fr' }).patch, { inv_lang: 'fr' })
  assert.ok(cleanInvoiceOptions({ inv_lang: 'xx' }).error)
  assert.ok(cleanInvoiceOptions({ inv_currency: 'JPY' }).error)
  assert.ok(cleanInvoiceOptions({ inv_currency: 'USD' }).error, 'a foreign currency needs a rate')
  assert.ok(cleanInvoiceOptions({ inv_currency: 'USD', inv_rate: -5 }).error)
  const ok = cleanInvoiceOptions({ inv_currency: 'USD', inv_rate: '1551.337' }).patch
  assert.equal(ok.inv_currency, 'USD'); assert.equal(ok.inv_rate, 1551.34); assert.match(ok.inv_rate_on, /^\d{4}-\d{2}-\d{2}$/)
  assert.deepEqual(cleanInvoiceOptions({ inv_currency: 'NGN', inv_rate: 5 }).patch, { inv_currency: 'NGN', inv_rate: null, inv_rate_on: null })
  assert.equal(convert(775000, 1550), 500); assert.equal(convert(1000, 0), null)
})

test('the client and server copies of the purchasing helpers are identical (they are shared by copy)', async () => {
  const fs = await import('node:fs'), path = await import('node:path'), { fileURLToPath } = await import('node:url')
  const here = path.dirname(fileURLToPath(import.meta.url))
  assert.equal(fs.readFileSync(path.join(here, '../src/lib/purchasingCore.js'), 'utf8'), fs.readFileSync(path.join(here, '../../client/src/lib/purchasing.js'), 'utf8'), 'Copy server/src/lib/purchasingCore.js to client/src/lib/purchasing.js')
})
