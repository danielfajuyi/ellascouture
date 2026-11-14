import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { naira, ymd, downloadCsv } from '../../lib/format'
import { Page, Kpi, Badge, Modal, Fld, BarChart, Tabs } from '../../components/admin/Ui'

const CATS = { income: ['Order payment', 'Gift card', 'Other income'], expense: ['Materials', 'Labor', 'Rent', 'Utilities', 'Marketing', 'Transport', 'Other'] }
const RANGES = ['This month', 'Last 30 days', 'This year', 'Custom']

function rangeFor(k) {
  const n = new Date()
  if (k === 'This month') return [ymd(new Date(n.getFullYear(), n.getMonth(), 1)), ymd(n)]
  if (k === 'Last 30 days') { const d = new Date(n); d.setDate(d.getDate() - 29); return [ymd(d), ymd(n)] }
  return [ymd(new Date(n.getFullYear(), 0, 1)), ymd(n)]
}

function EntryForm({ entry, onDone }) {
  const [f, setF] = useState({ type: entry.type || 'expense', category: entry.category || '', amount_ngn: entry.amount_ngn || '', occurred_on: entry.occurred_on || ymd(new Date()), description: entry.description || '' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save() {
    setBusy(true); setErr('')
    try { const body = { ...f, amount_ngn: Number(f.amount_ngn) }; entry.id ? await api(`/admin/transactions/${entry.id}`, { method: 'PATCH', body }) : await api('/admin/transactions', { method: 'POST', body }); onDone() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="row" style={{ gap: 20 }}>
        <Fld label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, category: '' })}><option value="income">Income</option><option value="expense">Expense</option></select></Fld>
        <Fld label="Category"><input list="cats" value={f.category} onChange={set('category')} /><datalist id="cats">{CATS[f.type].map((c) => <option key={c} value={c} />)}</datalist></Fld>
        <Fld label="Amount (NGN)"><input inputMode="decimal" value={f.amount_ngn} onChange={set('amount_ngn')} /></Fld>
        <Fld label="Date"><input type="date" value={f.occurred_on} onChange={set('occurred_on')} /></Fld>
      </div>
      <Fld label="Description"><input value={f.description} onChange={set('description')} placeholder="What was this for?" /></Fld>
      {err && <p className="err">{err}</p>}
      <div><button className="btn solid" disabled={busy || !Number(f.amount_ngn)} onClick={save}>Save entry</button></div>
    </div>
  )
}

export default function Finance() {
  const [range, setRange] = useState('This month')
  const [from, setFrom] = useState(() => rangeFor('This month')[0]); const [to, setTo] = useState(() => rangeFor('This month')[1])
  const [s, setS] = useState(null); const [tx, setTx] = useState([]); const [edit, setEdit] = useState(null); const [err, setErr] = useState('')
  const load = () => Promise.all([api(`/admin/finance/summary?from=${from}&to=${to}`), api(`/admin/transactions?from=${from}&to=${to}`)]).then(([a, b]) => { setS(a); setTx(b) }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [from, to])
  const pick = (k) => { setRange(k); if (k !== 'Custom') { const [a, b] = rangeFor(k); setFrom(a); setTo(b) } }
  const del = async (t) => { if (!confirm('Delete this entry?')) return; try { await api(`/admin/transactions/${t.id}`, { method: 'DELETE' }); load() } catch (e) { setErr(e.message) } }
  const exportCsv = () => downloadCsv(`finance_${from}_${to}.csv`, [['Date', 'Type', 'Category', 'Description', 'Amount (NGN)'], ...tx.map((t) => [t.occurred_on, t.type, t.category, t.description, t.amount_ngn])])
  const maxCat = Math.max(1, ...(s?.categories.map((c) => c.total) || [1]))

  return (
    <Page kicker="Financial analytics & accounting" title="Finance" actions={<><button className="btn" onClick={exportCsv}>Export CSV</button><button className="btn solid" onClick={() => setEdit({})}>Add entry</button></>}>
      <Tabs items={RANGES} value={range} onChange={pick} />
      {range === 'Custom' && <div className="row" style={{ gap: 20, marginBottom: 28 }}><Fld label="From" grow="0 1 200px"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Fld><Fld label="To" grow="0 1 200px"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Fld></div>}
      {err && <p className="err">{err}</p>}
      {s && (
        <>
          <div className="kpis">
            <Kpi label="Income" value={naira(s.income)} />
            <Kpi label="Expenses" value={naira(s.expenses)} />
            <Kpi label="Net profit" value={naira(s.net)} sub={`${s.count} entries`} />
            {s.vatIncluded !== undefined && <Kpi label={`VAT included in income (${s.vatRate}%)`} value={naira(s.vatIncluded)} sub="estimate: confirm with your accountant" />}
          </div>
          <div className="split" style={{ gap: 48, marginBottom: 56 }}>
            <div style={{ flex: '2 1 480px' }}>
              <p className="kicker" style={{ marginBottom: 16 }}>Income vs expenses · <span style={{ color: 'var(--gold)' }}>gold = income</span>, grey = expenses</p>
              <BarChart data={s.daily} />
            </div>
            <div style={{ flex: '1 1 300px' }}>
              <p className="kicker" style={{ marginBottom: 16 }}>By category</p>
              {s.categories.map((c) => <div className="bar-row" key={c.type + c.category}><span>{c.category}</span><i style={{ width: `${(c.total / maxCat) * 100}%`, opacity: c.type === 'income' ? 1 : 0.45 }} /><span>{naira(c.total)}</span></div>)}
              {s.categories.length === 0 && <p className="muted">Nothing yet.</p>}
            </div>
          </div>
        </>
      )}
      <p className="kicker" style={{ marginBottom: 16 }}>Entries</p>
      <div className="scroll-x"><table className="tbl">
        <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th>Amount</th><th></th></tr></thead>
        <tbody>{tx.map((t) => (
          <tr key={t.id}><td>{t.occurred_on}</td><td><Badge s={t.type} /></td><td>{t.category}</td><td>{t.description}</td>
            <td style={{ color: t.type === 'expense' ? '#e08a7a' : '#8fc9a0' }}>{t.type === 'expense' ? '−' : '+'}{naira(t.amount_ngn)}</td>
            <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><button className="pill" onClick={() => setEdit(t)}>Edit</button><button className="pill" onClick={() => del(t)}>Delete</button></div></td></tr>
        ))}</tbody>
      </table></div>
      {tx.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No entries in this range.</p>}
      <p className="muted" style={{ fontSize: 13, marginTop: 24 }}>Paystack payments, material costs (when an order is confirmed) and labor (when a task is done) are added automatically. Amounts are in NGN. Check tax/VAT treatment with your accountant.</p>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit entry' : 'New entry'}>{edit && <EntryForm key={edit.id || 'new'} entry={edit} onDone={() => { setEdit(null); load() }} />}</Modal>
    </Page>
  )
}
