import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShareBars, TrendBars } from '../../components/ui/Charts'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, Select, Seg, Stat, TabBar } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { downloadCsv, fmtDate, naira, ymd } from '../../lib/format'
import { orderNo } from '../../lib/orders'
import ReceiptField from '../../components/ReceiptField'
import Icon from '../../components/ui/Icon'
import Profitability from './Profitability'
import TaxReport from './TaxReport'

const EXP = ['Materials', 'Labour', 'Rent', 'Utilities', 'Marketing', 'Transport', 'Equipment', 'Other']
const INC = ['Order payment', 'Gift card', 'Alteration', 'Other']

export default function Finance() {
  const toast = useToast(), [sp, setSp] = useSearchParams()
  const [tab, setTab] = useState('overview'), [an, setAn] = useState(null), [err, setErr] = useState('')
  const now = new Date(), [from, setFrom] = useState(ymd(new Date(now.getFullYear(), now.getMonth(), 1))), [to, setTo] = useState(ymd(now))
  const [tx, setTx] = useState(null), [sum, setSum] = useState(null), [pays, setPays] = useState(null), [edit, setEdit] = useState(null), [type, setType] = useState('all')
  const [owed, setOwed] = useState(null)
  const loadAn = () => { api('/admin/analytics').then(setAn).catch((e) => setErr(e.message)); api('/admin/vendors').then((v) => setOwed(v.totals?.owed ?? null)).catch(() => {}) }
  const loadLedger = () => Promise.all([api(`/admin/transactions?from=${from}&to=${to}`), api(`/admin/finance/summary?from=${from}&to=${to}`)]).then(([t, s]) => { setTx(t); setSum(s) }).catch((e) => setErr(e.message))
  useEffect(() => { loadAn() }, [])
  useEffect(() => { loadLedger() }, [from, to])
  useEffect(() => { if (tab === 'payments' && !pays) api('/admin/payments').then(setPays).catch((e) => setErr(e.message)) }, [tab])
  useEffect(() => { if (sp.get('new') === '1') { setTab('ledger'); setEdit({ type: 'expense', category: 'Materials', amount_ngn: '', description: '', occurred_on: ymd(new Date()) }); setSp({}, { replace: true }) } }, [sp])
  const shown = (tx || []).filter((t) => type === 'all' || t.type === type)
  const preset = (k) => { const d = new Date(); if (k === 'month') { setFrom(ymd(new Date(d.getFullYear(), d.getMonth(), 1))); setTo(ymd(d)) } if (k === 'last') { setFrom(ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1))); setTo(ymd(new Date(d.getFullYear(), d.getMonth(), 0))) } if (k === 'year') { setFrom(`${d.getFullYear()}-01-01`); setTo(ymd(d)) } }

  async function save() {
    try { const b = { ...edit, amount_ngn: Number(edit.amount_ngn), vat_ngn: Number(edit.vat_ngn) || 0, receipt_url: edit.receipt_url || null }; delete b.err; await api(edit.id ? `/admin/transactions/${edit.id}` : '/admin/transactions', { method: edit.id ? 'PATCH' : 'POST', body: b }); toast('Saved'); setEdit(null); loadLedger(); loadAn() } catch (e) { setEdit({ ...edit, err: e.message }) }
  }
  const del = async (t) => { if (!confirm('Delete this entry?')) return; await api(`/admin/transactions/${t.id}`, { method: 'DELETE' }); toast('Deleted'); loadLedger(); loadAn() }

  return (
    <Page kicker="Money in & out" title="Finance" actions={<Btn variant="gold" icon="plus" onClick={() => { setTab('ledger'); setEdit({ type: 'expense', category: 'Materials', amount_ngn: '', description: '', occurred_on: ymd(new Date()) }) }}>Add entry</Btn>}>
      {err && <Msg>{err}</Msg>}
      <TabBar id="fin" value={tab} onChange={setTab} items={[['overview', 'Revenue'], ['profit', 'Profitability'], ['tax', 'Tax & VAT'], ['ledger', 'Ledger'], ['payments', 'Payments']]} />

      {tab === 'overview' && (!an ? <Loading rows={3} h={130} /> : (
        <div className="vs" style={{ '--g': '16px' }}>
          <div className="g3">
            <Stat icon="trend" tone="gold" label="All-time billed" value={an.billed} money foot={`${an.orders} orders · avg ${naira(an.avgOrder)}`} />
            <Stat icon="check" tone="sage" label="Total collected" value={an.collected} money foot={`${an.collectionRate}% of billed`} />
            <Stat icon="alert" tone="rose" label="Outstanding" value={an.outstanding} money foot="Still to collect" />
            <Stat icon="calendar" tone="sky" label="This month" value={an.thisMonth} money foot={`Expenses ${naira(an.expensesMonth)}`} />
            <Stat icon="clock" tone="plum" label="This week" value={an.thisWeek} money />
            <Stat icon="wallet" tone="amber" label="Last month" value={an.lastMonth} money />
            {owed != null && <Stat icon="box" tone={owed > 0 ? 'rose' : 'sage'} label="Owed to suppliers" value={owed} money foot="For goods already received" />}
          </div>
          <Card title="Revenue trend · last 6 months" big action={<div className="legend"><span><i style={{ background: 'var(--gold)' }} />Income</span><span><i style={{ background: 'var(--fg)', opacity: .3 }} />Expenses</span></div>}><TrendBars data={an.trend} height={240} /></Card>
          <div className="g2">
            <Card title="Income by category" big>{an.byCategory.length ? <ShareBars items={an.byCategory} format={naira} /> : <p className="mute">No income recorded yet.</p>}</Card>
            <Card title="How customers pay" big>{an.byMethod.length ? <ShareBars items={an.byMethod} format={naira} /> : <p className="mute">No payments yet.</p>}</Card>
            <Card title="Bespoke vs ready-to-wear" big>{an.byType.map((t) => <div key={t.name} className="kv2"><span>{t.name} <span className="mute">({t.count})</span></span><span className="num">{naira(t.total)}</span></div>)}</Card>
            <Card title="Top customers" big>{an.topClients.length ? an.topClients.map((c) => <div key={c.id} className="li"><Avatar name={c.name} size="sm" /><div className="t"><b>{c.name}</b><span>{c.orders} order{c.orders > 1 ? 's' : ''}</span></div><b className="num">{naira(c.paid)}</b></div>) : <p className="mute">Nothing yet.</p>}</Card>
          </div>
        </div>
      ))}

      {tab === 'profit' && <Profitability />}
      {tab === 'tax' && <TaxReport />}

      {tab === 'ledger' && (
        <div className="vs" style={{ '--g': '16px' }}>
          <div className="hs wrapx"><Seg id="lp" value="" onChange={preset} items={[['month', 'This month'], ['last', 'Last month'], ['year', 'This year']]} /><div style={{ width: 160 }}><Field label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div><div style={{ width: 160 }}><Field label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div><span className="sp" /><Btn variant="ghost" icon="download" onClick={() => downloadCsv(`ledger-${from}-${to}.csv`, [['Date', 'Type', 'Category', 'Description', 'Amount'], ...shown.map((t) => [t.occurred_on, t.type, t.category, t.description, t.amount_ngn])])}>Export CSV</Btn></div>
          {sum && <div className="g3"><Stat icon="trend" tone="sage" label="Income" value={sum.income} money /><Stat icon="wallet" tone="rose" label="Expenses" value={sum.expenses} money /><Stat icon="sparkle" tone="gold" label="Net" value={sum.net} money neg={sum.net < 0} pos={sum.net > 0} foot={sum.vatIncluded != null ? `VAT included in income: ${naira(sum.vatIncluded)}` : undefined} /></div>}
          <Seg id="lt" value={type} onChange={setType} items={[['all', 'All'], ['income', 'Income'], ['expense', 'Expenses']]} />
          {!tx ? <Loading /> : shown.length === 0 ? <Empty icon="wallet" title="No entries in this period" action={<Btn variant="gold" icon="plus" onClick={() => setEdit({ type: 'expense', category: 'Materials', amount_ngn: '', description: '', occurred_on: ymd(new Date()) })}>Add entry</Btn>} /> : (
            <Card pad={false}><div style={{ padding: '6px 20px' }}>{shown.map((t) => (
              <div key={t.id} className="li"><span className="av sm" style={{ '--c': t.type === 'income' ? 'var(--t-sage)' : 'var(--t-rose)' }}>{t.type === 'income' ? '+' : '–'}</span><div className="t"><b>{t.description || t.category}</b><span>{t.category} · {fmtDate(t.occurred_on)}</span></div>{t.receipt_url && <a href={t.receipt_url} target="_blank" rel="noreferrer" className="icon-bt" style={{ width: 34, height: 34 }} aria-label="View receipt"><Icon n="receipt" size={16} /></a>}{t.type === 'expense' && !t.receipt_url && Number(t.amount_ngn) >= 5000 && !/^(mat|task):/.test(t.reference || '') && <Chip sm tone="t-amber">Needs receipt</Chip>}<b className="num" style={{ color: t.type === 'income' ? 'var(--t-sage)' : undefined }}>{t.type === 'income' ? '+' : '–'}{naira(t.amount_ngn)}</b><Btn size="sm" variant="ghost" icon="edit" onClick={() => setEdit({ ...t })} aria-label="Edit" /><Btn size="sm" variant="ghost" icon="trash" onClick={() => del(t)} aria-label="Delete" /></div>))}</div></Card>)}
        </div>
      )}

      {tab === 'payments' && (!pays ? <Loading /> : pays.length === 0 ? <Empty icon="card" title="No payments yet" /> : (
        <Card pad={false}><div className="scrollx" style={{ padding: '18px 0' }}><table className="tbl2"><thead><tr><th>Date</th><th>Customer</th><th>For</th><th>Method</th><th className="r">Amount</th></tr></thead>
          <tbody>{pays.map((p) => <tr key={p.id || p.reference}><td>{fmtDate(String(p.paid_at || p.created_at).slice(0, 10))}</td><td>{p.profiles?.full_name || '—'}</td><td>{p.kind === 'gift_card' ? 'Gift card' : p.orders ? orderNo(p.orders) : 'Order'}</td><td><Chip sm tone={p.method && p.method !== 'paystack' ? 't-amber' : 't-sky'}>{p.method || 'paystack'}</Chip></td><td className="r num">{naira(p.amount_ngn)}</td></tr>)}</tbody></table></div></Card>
      ))}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit entry' : 'Add entry'} foot={<><Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="gold" disabled={!(Number(edit?.amount_ngn) > 0)} onClick={save}>Save</Btn></>}>
        {edit && <div className="vs" style={{ '--g': '14px' }}>
          <Seg id="et" block value={edit.type} onChange={(t) => setEdit({ ...edit, type: t, category: t === 'income' ? INC[0] : EXP[0] })} items={[['expense', 'Expense'], ['income', 'Income']]} />
          <Field label="Amount" inputMode="decimal" affix="₦" value={edit.amount_ngn} onChange={(e) => setEdit({ ...edit, amount_ngn: e.target.value.replace(/[^\d.]/g, '') })} />
          <Select label="Category" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{(edit.type === 'income' ? INC : EXP).map((c) => <option key={c}>{c}</option>)}</Select>
          <Field label="Description" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          {edit.type === 'expense' && <Field label="VAT charged by the supplier (optional)" inputMode="decimal" affix="₦" value={edit.vat_ngn || ''} onChange={(e) => setEdit({ ...edit, vat_ngn: e.target.value.replace(/[^\d.]/g, '') })} hint="Only if the receipt shows VAT. It reduces the VAT you owe." />}
          {edit.type === 'expense' && <ReceiptField value={edit.receipt_url || ''} onChange={(u) => setEdit({ ...edit, receipt_url: u })} />}
          <Field label="Date" type="date" value={edit.occurred_on} onChange={(e) => setEdit({ ...edit, occurred_on: e.target.value })} />
          <Msg>{edit.err}</Msg>
        </div>}
      </Sheet>
    </Page>
  )
}
