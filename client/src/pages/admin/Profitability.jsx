import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShareBars } from '../../components/ui/Charts'
import { Avatar, Banner, Btn, Chip, Empty, FChips, Field, Loading, Msg, Seg, SearchBox, Stat } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { downloadCsv, fmtDate, naira } from '../../lib/format'

export const MARGIN = { healthy: ['Healthy', 't-sage'], low: ['Low margin', 't-amber'], loss: ['Loss', 't-rose'], no_costs: ['Costs missing', 't-mute'], unpriced: ['No price', 't-mute'] }
export const MarginChip = ({ r, sm }) => { const [l, t] = MARGIN[r.state] || MARGIN.healthy; return <Chip sm={sm} tone={t}>{r.margin != null ? `${r.margin}%` : l}{r.margin != null && r.state !== 'healthy' ? ` · ${l}` : ''}</Chip> }

export default function Profitability() {
  const nav = useNavigate(), toast = useToast()
  const [d, setD] = useState(null), [err, setErr] = useState(''), [f, setF] = useState('all'), [scope, setScope] = useState('all'), [q, setQ] = useState(''), [target, setTarget] = useState('')
  const load = () => api('/admin/costing').then((x) => { setD(x); setTarget(String(x.targetMargin)); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const rows = useMemo(() => (d?.rows || []).filter((r) => r.state !== 'unpriced')
    .filter((r) => scope === 'all' || (scope === 'done' ? r.status === 'completed' : r.status !== 'completed'))
    .filter((r) => f === 'all' || (f === 'low' ? ['low', 'loss'].includes(r.state) : f === 'missing' ? r.state === 'no_costs' : r.state === 'healthy'))
    .filter((r) => !q || `${r.code} ${r.client} ${r.piece}`.toLowerCase().includes(q.toLowerCase())), [d, f, scope, q])
  const saveTarget = async () => { try { await api('/admin/settings/costing', { method: 'PUT', body: { target_margin: Math.min(95, Math.max(1, Number(target) || 35)) } }); toast('Target margin saved'); load() } catch (e) { setErr(e.message) } }
  if (!d) return err ? <Msg>{err}</Msg> : <Loading rows={3} h={120} />
  const s = d.summary
  return (
    <div className="vs" style={{ '--g': '16px' }}>
      {s.noCosts > 0 && <Banner tone="amber" icon="info" title={`${s.noCosts} order${s.noCosts > 1 ? 's have' : ' has'} no costs recorded yet.`}>Materials are recorded when you confirm an order, and labour when a task is ticked off. Until then the profit shown would be too high, so they are left out of the averages.</Banner>}
      <div className="g4">
        <Stat icon="trend" tone="gold" label={d.vatEnabled ? 'Sales (excl. VAT)' : 'Sales'} value={s.revenue} money foot={`${s.costed} costed orders`} />
        <Stat icon="scissors" tone="rose" label="Production costs" value={s.cost} money foot="Materials, labour, extras" />
        <Stat icon="wallet" tone={s.profit >= 0 ? 'sage' : 'rose'} label="Profit" value={s.profit} money neg={s.profit < 0} />
        <Stat icon="sparkle" tone={s.margin != null && s.margin < d.targetMargin ? 'amber' : 'sage'} label="Average margin" value={s.margin != null ? `${s.margin}%` : '—'} foot={`Target ${d.targetMargin}% · ${s.low} below target`} />
      </div>
      <div className="g2" style={{ alignItems: 'start' }}>
        <section className="card pad"><div className="card-h"><h3 className="card-t big">Where the money goes</h3></div>{s.byCategory.length ? <ShareBars items={s.byCategory} format={naira} /> : <p className="mute">No costs recorded yet.</p>}</section>
        <section className="card pad"><div className="card-h"><h3 className="card-t big">Target margin</h3></div>
          <p className="mute" style={{ fontSize: 14, marginBottom: 12 }}>Orders below this margin are flagged. Margin = (price without VAT − costs) ÷ price without VAT.</p>
          <div className="hs" style={{ alignItems: 'flex-start', maxWidth: 320 }}><div className="sp"><Field label="Target margin" inputMode="numeric" affix="%" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, '').slice(0, 2))} /></div><Btn variant="gold" style={{ height: 54 }} onClick={saveTarget} disabled={Number(target) === d.targetMargin}>Save</Btn></div></section>
      </div>
      <div className="hs wrapx" style={{ '--g': '12px' }}>
        <Seg id="pfs" value={scope} onChange={setScope} items={[['all', 'All'], ['done', 'Delivered'], ['open', 'In progress']]} />
        <div className="sp" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search order, customer or piece" /></div>
        <Btn variant="ghost" icon="download" onClick={() => downloadCsv('profitability.csv', [['Order', 'Customer', 'Piece', 'Price excl. VAT', 'Costs', 'Profit', 'Margin %', 'Status'], ...rows.map((r) => [r.code, r.client, r.piece, r.revenue, r.cost, r.profit, r.margin ?? '', r.state])])}>Export</Btn>
      </div>
      <FChips value={f} onChange={setF} items={[['all', 'All'], ['low', 'Below target', s.low], ['missing', 'Costs missing', s.noCosts], ['healthy', 'Healthy']]} />
      {rows.length === 0 ? <Empty icon="wallet" title="Nothing to show" text="Priced orders appear here with their costs and margin." /> : (
        <div className="card scrollx" style={{ padding: '18px 0' }}>
          <table className="tbl2"><thead><tr><th>Order</th><th>Customer</th><th className="r">Price</th><th className="r">Costs</th><th className="r">Profit</th><th>Margin</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="click" onClick={() => nav(`/admin/orders?o=${r.id}&t=profit`)}>
                <td><b>{r.code}</b><div className="mute" style={{ fontSize: 12.5 }}>{r.piece}</div></td><td><div className="hs"><Avatar name={r.client} size="sm" />{r.client}</div></td>
                <td className="r num">{naira(r.revenue)}</td><td className="r num">{r.cost ? naira(r.cost) : '—'}</td>
                <td className="r num" style={{ color: r.state === 'no_costs' ? 'var(--fg3)' : r.profit < 0 ? 'var(--t-rose)' : undefined }}>{r.state === 'no_costs' ? '—' : naira(r.profit)}</td><td><MarginChip r={r} sm /></td>
              </tr>))}</tbody></table>
        </div>
      )}
    </div>
  )
}
