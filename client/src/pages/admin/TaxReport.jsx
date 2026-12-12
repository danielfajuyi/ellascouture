import { useEffect, useRef, useState } from 'react'
import { ShareBars } from '../../components/ui/Charts'
import Icon from '../../components/ui/Icon'
import { Banner, Btn, Card, Chip, Field, Loading, Msg, Seg, Stat } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api, uploadImage } from '../../lib/api'
import { downloadCsv, fmtDate, naira, ymd } from '../../lib/format'

const preset = (k) => {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), last = (yy, mm) => new Date(yy, mm + 1, 0).getDate()
  if (k === 'month') return [ymd(new Date(y, m, 1)), ymd(new Date(y, m, last(y, m)))]
  if (k === 'last') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))]
  if (k === 'quarter') { const q = Math.floor(m / 3) * 3; return [ymd(new Date(y, q, 1)), ymd(new Date(y, q + 3, 0))] }
  return [`${y}-01-01`, `${y}-12-31`]
}

export default function TaxReport() {
  const toast = useToast()
  const [kind, setKind] = useState('month'), [range, setRange] = useState(preset('month')), [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState('')
  const load = () => api(`/admin/tax-report?from=${range[0]}&to=${range[1]}`).then((x) => { setD(x); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { setD(null); load() }, [range[0], range[1]])
  const pick = (k) => { setKind(k); if (k !== 'custom') setRange(preset(k)) }

  const attach = async (row, file) => {
    setBusy(row.id)
    try { const url = await uploadImage(file); await api(`/admin/transactions/${row.id}`, { method: 'PATCH', body: { type: 'expense', category: row.category, amount_ngn: row.amount_ngn, description: row.description, occurred_on: row.occurred_on, receipt_url: url } }); toast('Receipt attached'); load() } catch (e) { toast(e.message, { tone: 'rose' }) }
    setBusy('')
  }
  const print = () => { document.body.classList.add('is-print'); const done = () => { document.body.classList.remove('is-print'); window.removeEventListener('afterprint', done) }; window.addEventListener('afterprint', done); window.print() }
  const exportCsv = () => d && downloadCsv(`tax-report-${d.from}-to-${d.to}.csv`, [
    ['Month', 'Income (gross)', 'Output VAT', 'Expenses', 'Input VAT', 'VAT payable'], ...d.months.map((m) => [m.label, m.income, m.outputVat, m.expenses, m.inputVat, m.vatPayable]), [],
    ['Income by category', 'Amount'], ...d.incomeByCategory.map((x) => [x.name, x.total]), [], ['Expenses by category', 'Amount'], ...d.expenseByCategory.map((x) => [x.name, x.total]), [],
    ['Summary'], ['Gross income', d.grossIncome], ['Output VAT', d.outputVat], ['Input VAT', d.inputVat], ['VAT payable', d.vatPayable], ['Total expenses', d.totalExpenses], ['Profit before tax', d.profitBeforeTax]])

  return (
    <div className="vs" style={{ '--g': '16px' }}>
      <div className="hs wrapx noprint" style={{ '--g': '12px' }}>
        <Seg id="txp" value={kind} onChange={pick} items={[['month', 'This month'], ['last', 'Last month'], ['quarter', 'This quarter'], ['year', 'This year'], ['custom', 'Custom']]} />
        {kind === 'custom' && <><div style={{ width: 160 }}><Field label="From" type="date" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} /></div><div style={{ width: 160 }}><Field label="To" type="date" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} /></div></>}
        <span className="sp" /><Btn variant="ghost" icon="download" onClick={exportCsv} disabled={!d}>Export CSV</Btn><Btn variant="soft" icon="print" onClick={print} disabled={!d}>Print / save as PDF</Btn>
      </div>
      <Msg>{err}</Msg>
      {!d ? (err ? null : <Loading rows={3} h={120} />) : (
        <div className="vs" style={{ '--g': '16px' }} id="tax-report">
          <div className="print-only" style={{ display: 'none' }}><h2 className="serif" style={{ fontSize: 26 }}>{d.business?.name} · Tax & VAT summary</h2><p>{d.business?.tax_id ? `Tax ID ${d.business.tax_id} · ` : ''}{fmtDate(d.from)} to {fmtDate(d.to)}</p></div>
          {!d.vatEnabled && <Banner tone="amber" icon="info" title="VAT is switched off.">The figures below show no VAT. If you are VAT-registered, set <b>VAT_ENABLED=true</b> on the server so sales are split into net sales and VAT.</Banner>}
          <div className="g3">
            <Stat icon="trend" tone="gold" label="Sales (gross)" value={d.grossIncome} money foot={d.exemptIncome ? `${naira(d.exemptIncome)} excluded (gift cards)` : 'All income recorded'} />
            <Stat icon="receipt" tone="sky" label={`Output VAT (${d.vatRate}%)`} value={d.outputVat} money foot="Included in what customers paid" />
            <Stat icon="wallet" tone="plum" label="Input VAT" value={d.inputVat} money foot="Charged to you by suppliers" />
            <Stat icon="alert" tone={d.vatPayable > 0 ? 'rose' : 'sage'} label={d.vatPayable >= 0 ? 'VAT payable (estimate)' : 'VAT credit (estimate)'} value={Math.abs(d.vatPayable)} money />
            <Stat icon="orders" tone="amber" label="Expenses" value={d.totalExpenses} money />
            <Stat icon="sparkle" tone={d.profitBeforeTax >= 0 ? 'sage' : 'rose'} label="Profit before tax" value={d.profitBeforeTax} money neg={d.profitBeforeTax < 0} foot="Net sales minus costs, after recoverable VAT" />
          </div>
          <Card title="Month by month" big><div className="scrollx"><table className="tbl2"><thead><tr><th>Month</th><th className="r">Sales</th><th className="r">Output VAT</th><th className="r">Expenses</th><th className="r">Input VAT</th><th className="r">VAT payable</th></tr></thead>
            <tbody>{d.months.map((m) => <tr key={m.key}><td><b>{m.label}</b></td><td className="r num">{naira(m.income)}</td><td className="r num">{naira(m.outputVat)}</td><td className="r num">{naira(m.expenses)}</td><td className="r num">{naira(m.inputVat)}</td><td className="r num"><b>{naira(m.vatPayable)}</b></td></tr>)}</tbody></table></div></Card>
          <div className="g2">
            <Card title="Income by category" big>{d.incomeByCategory.length ? <ShareBars items={d.incomeByCategory} format={naira} /> : <p className="mute">No income in this period.</p>}</Card>
            <Card title="Expenses by category" big>{d.expenseByCategory.length ? <ShareBars items={d.expenseByCategory} format={naira} /> : <p className="mute">No expenses in this period.</p>}</Card>
          </div>
          <Card title="Receipts" big action={<Chip tone={d.receipts.missing ? 't-amber' : 't-sage'} dot>{d.receipts.missing ? `${d.receipts.missing} missing` : 'All attached'}</Chip>}>
            <p className="mute" style={{ fontSize: 13.5, marginBottom: 10 }}>Expenses of {naira(d.receipts.threshold)} or more should have a receipt. Materials and labour recorded by the system do not need one.</p>
            {d.missingReceipts.length === 0 ? <p style={{ color: 'var(--t-sage)', fontWeight: 600 }}>Every larger expense has a receipt. 🎉</p> : d.missingReceipts.map((r) => (
              <div key={r.id} className="li"><div className="t"><b>{r.description || r.category}</b><span>{r.category} · {fmtDate(r.occurred_on)}</span></div><b className="num">{naira(r.amount_ngn)}</b>
                <label className="bt sm noprint" style={{ cursor: 'pointer' }}><Icon n={busy === r.id ? 'clock' : 'camera'} />{busy === r.id ? '…' : 'Add receipt'}<input hidden type="file" accept="image/*" capture="environment" onChange={(e) => e.target.files[0] && attach(r, e.target.files[0])} /></label></div>
            ))}
          </Card>
          <p className="mute noprint" style={{ fontSize: 12.5 }}>These figures are estimates from what you have recorded, to help your accountant. Gift cards are left out of VAT until they are used. VAT returns are normally due by the 21st of the following month; confirm current rules and your filing schedule with your accountant or the tax authority.</p>
        </div>
      )}
    </div>
  )
}
