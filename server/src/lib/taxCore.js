// Tax and VAT report for the accountant. PURE (no database). Figures are ESTIMATES from what was recorded.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const vatIn = (gross, rate) => Math.round((gross * rate) / (100 + rate))
const group = (rows) => Object.entries(rows.reduce((a, r) => { const k = r.category || 'Other'; a[k] = (a[k] || 0) + Number(r.amount_ngn || 0); return a }, {})).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total)
// Entries the system books itself (materials used, labour) are derived from other records, so they do not need a receipt.
const AUTO_REF = /^(mat|task):/

export function buildTaxReport({ transactions = [], from, to, vat = { enabled: false, rate: 7.5 }, exemptIncome = ['Gift card'], receiptThreshold = 5000 }) {
  const inRange = transactions.filter((t) => t.occurred_on >= from && t.occurred_on <= to)
  const income = inRange.filter((t) => t.type === 'income'), expenses = inRange.filter((t) => t.type === 'expense')
  const sum = (a, f = (t) => Number(t.amount_ngn || 0)) => a.reduce((s, t) => s + f(t), 0)

  const grossIncome = sum(income)
  const exempt = sum(income.filter((t) => exemptIncome.includes(t.category)))
  const vatable = grossIncome - exempt
  const outputVat = vat.enabled ? vatIn(vatable, vat.rate) : 0
  const netSales = grossIncome - outputVat
  const totalExpenses = sum(expenses)
  const inputVat = vat.enabled ? Math.round(sum(expenses, (t) => Number(t.vat_ngn || 0))) : 0
  const vatPayable = outputVat - inputVat

  // month-by-month, so the accountant can match each filing period
  const months = []
  for (let d = new Date(`${from.slice(0, 7)}-01T12:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) {
    const key = d.toISOString().slice(0, 7)
    const inc = income.filter((t) => t.occurred_on.startsWith(key)), exp = expenses.filter((t) => t.occurred_on.startsWith(key))
    const gi = sum(inc), ex = sum(inc.filter((t) => exemptIncome.includes(t.category)))
    const ov = vat.enabled ? vatIn(gi - ex, vat.rate) : 0, iv = vat.enabled ? Math.round(sum(exp, (t) => Number(t.vat_ngn || 0))) : 0
    months.push({ key, label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, income: gi, outputVat: ov, expenses: sum(exp), inputVat: iv, vatPayable: ov - iv })
  }
  const missingReceipts = expenses.filter((t) => Number(t.amount_ngn) >= receiptThreshold && !t.receipt_url && !AUTO_REF.test(String(t.reference || '')))
    .sort((a, b) => Number(b.amount_ngn) - Number(a.amount_ngn))
  const manualExpenses = expenses.filter((t) => !AUTO_REF.test(String(t.reference || '')))

  return {
    from, to, vatEnabled: vat.enabled, vatRate: vat.rate,
    grossIncome, exemptIncome: exempt, vatableIncome: vatable, outputVat, netSales,
    totalExpenses, inputVat, vatPayable, profitBeforeTax: netSales - (totalExpenses - inputVat),
    incomeByCategory: group(income), expenseByCategory: group(expenses), months,
    receipts: { required: manualExpenses.filter((t) => Number(t.amount_ngn) >= receiptThreshold).length, missing: missingReceipts.length, threshold: receiptThreshold },
    missingReceipts: missingReceipts.slice(0, 50).map((t) => ({ id: t.id, occurred_on: t.occurred_on, category: t.category, description: t.description, amount_ngn: Number(t.amount_ngn) })),
  }
}

// Handy presets for the page and the tests: returns [from, to] in YYYY-MM-DD
export function periodRange(kind, today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), p = (n) => String(n).padStart(2, '0')
  const lastDay = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate()
  if (kind === 'month') return [`${y}-${p(m)}-01`, `${y}-${p(m)}-${p(lastDay(y, m))}`]
  if (kind === 'last') { const mm = m === 1 ? 12 : m - 1, yy = m === 1 ? y - 1 : y; return [`${yy}-${p(mm)}-01`, `${yy}-${p(mm)}-${p(lastDay(yy, mm))}`] }
  if (kind === 'quarter') { const q = Math.floor((m - 1) / 3) * 3 + 1; return [`${y}-${p(q)}-01`, `${y}-${p(q + 2)}-${p(lastDay(y, q + 2))}`] }
  return [`${y}-01-01`, `${y}-12-31`]
}
