import { useEffect, useState } from 'react'
import ReceiptField from '../../components/ReceiptField'
import { Banner, Btn, Field, Msg, Select } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { fmtDate, naira } from '../../lib/format'
import { MarginChip } from './Profitability'

// Owner view inside an order: what it cost to make, and what is left.
export default function OrderProfit({ order }) {
  const toast = useToast()
  const [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [f, setF] = useState({ category: 'Outsourced work', amount_ngn: '', description: '', receipt_url: '' })
  const load = () => api(`/admin/orders/${order.id}/costs`).then((x) => { setD(x); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [order.id, order.total_ngn])
  const add = async () => { setBusy(true); setErr(''); try { await api(`/admin/orders/${order.id}/costs`, { method: 'POST', body: { ...f, amount_ngn: Number(f.amount_ngn), receipt_url: f.receipt_url || null } }); toast('Cost added'); setF({ ...f, amount_ngn: '', description: '', receipt_url: '' }); load() } catch (e) { setErr(e.message) } setBusy(false) }
  const remove = async (c) => { if (!confirm('Delete this cost?')) return; try { await api(`/admin/transactions/${c.id}`, { method: 'DELETE' }); load() } catch (e) { setErr(e.message) } }
  if (!d) return err ? <Msg>{err}</Msg> : <p className="mute">Loading…</p>
  const s = d.summary, auto = (c) => /^(mat|task):/.test(c.reference || '')
  return (
    <div className="vs" style={{ '--g': '18px' }}>
      <div className="card flat" style={{ padding: 16 }}>
        <div className="hs"><div className="sp"><div className="mute" style={{ fontSize: 12.5 }}>Profit so far</div><b className="serif num" style={{ fontSize: 30, color: s.profit < 0 ? 'var(--t-rose)' : s.state === 'no_costs' ? 'var(--fg3)' : 'var(--t-sage)' }}>{s.state === 'no_costs' ? '—' : naira(s.profit)}</b></div><MarginChip r={s} /></div>
        <div className="divider" />
        <div className="kv2" style={{ borderTop: 0 }}><span>Price</span><span className="num">{naira(s.total)}</span></div>
        {s.vat > 0 && <div className="kv2"><span>VAT (for the tax office)</span><span className="num">− {naira(s.vat)}</span></div>}
        <div className="kv2"><span>Costs recorded</span><span className="num">− {naira(s.cost)}</span></div>
        {s.minPrice != null && s.state !== 'healthy' && s.state !== 'no_costs' && <p className="mute" style={{ fontSize: 13, marginTop: 8 }}>To reach a {s.targetMargin}% margin on these costs, the price would need to be about <b>{naira(s.minPrice)}</b>.</p>}
      </div>
      {s.state === 'no_costs' && <Banner tone="amber" icon="info" title="No costs yet.">Confirm the order in the Production tab to record the materials used, and tick off tasks for labour. You can also add costs below.</Banner>}

      <div>
        <div className="card-t" style={{ marginBottom: 8 }}>Costs</div>
        {d.rows.length === 0 ? <p className="mute">Nothing recorded.</p> : d.rows.map((c) => (
          <div key={c.id} className="li"><div className="t"><b>{c.description || c.category}</b><span>{c.category === 'Labor' ? 'Labour' : c.category} · {fmtDate(c.occurred_on)}{auto(c) ? ' · recorded automatically' : ''}</span></div>
            {c.receipt_url && <a className="link" href={c.receipt_url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>Receipt</a>}<b className="num">{naira(c.amount_ngn)}</b>{!auto(c) && <Btn size="sm" variant="ghost" icon="trash" onClick={() => remove(c)} aria-label="Delete cost" />}</div>
        ))}
      </div>

      <div className="vs" style={{ '--g': '12px' }}>
        <div className="card-t">Add a cost</div>
        <div className="fgrid c2"><Select label="Type" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{d.categories.filter((c) => c !== 'Materials' && c !== 'Labour').map((c) => <option key={c}>{c}</option>)}<option>Materials</option><option>Labour</option></Select><Field label="Amount" inputMode="decimal" affix="₦" value={f.amount_ngn} onChange={(e) => setF({ ...f, amount_ngn: e.target.value.replace(/[^\d.]/g, '') })} /></div>
        <Field label="What was it for?" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <ReceiptField value={f.receipt_url} onChange={(u) => setF({ ...f, receipt_url: u })} />
        <Msg>{err}</Msg>
        <Btn variant="gold" busy={busy} disabled={!(Number(f.amount_ngn) > 0)} onClick={add} icon="plus" style={{ width: 'fit-content' }}>Add cost</Btn>
        <p className="mute" style={{ fontSize: 12.5 }}>Added costs also appear in your Finance ledger as expenses for this order.</p>
      </div>
    </div>
  )
}
