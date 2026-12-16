import { useEffect, useState } from 'react'
import { Banner, Card, Chip, Empty, Loading, Msg, Page, Seg, Stat } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'

const RANGES = [['30', '30 days'], ['90', '90 days'], ['180', '6 months'], ['365', 'Year'], ['0', 'All time']]
const Delta = ({ v }) => (v == null ? null : <Chip sm tone={v >= 0 ? 't-sage' : 't-rose'}>{v >= 0 ? '▲' : '▼'} {Math.abs(v)}%</Chip>)
const Bar = ({ value, max, tone = 'var(--gold)' }) => <div style={{ height: 8, borderRadius: 99, background: 'var(--surface2)', overflow: 'hidden' }}><div style={{ width: `${max > 0 ? Math.max(2, (value / max) * 100) : 0}%`, height: '100%', background: tone, borderRadius: 99 }} /></div>

// Where enquiries come from and what turns into paid orders. Counted from your own records: no tracking of visitors.
export default function Analytics() {
  const [days, setDays] = useState('90'), [d, setD] = useState(null), [err, setErr] = useState('')
  useEffect(() => { setD(null); api(`/admin/analytics?days=${days}`).then((r) => { setD(r); setErr('') }).catch((e) => setErr(e.message)) }, [days])
  const f = d?.funnel, steps = f ? [['Started a quote request', f.started], ['Sent it to us', f.submitted], ['Received a quote', f.quoted], ['Paid a deposit', f.booked]] : []
  const maxSrc = Math.max(1, ...(d?.sources || []).map((s) => s.enquiries)), maxProd = Math.max(1, ...(d?.products || []).map((p) => p.revenue)), maxTrend = Math.max(1, ...(d?.trend || []).map((t) => t.enquiries))
  return (
    <Page kicker="Money" title="Analytics" sub="Where your enquiries come from and which designs turn into paid orders." actions={<Seg id="anr" value={days} onChange={setDays} items={RANGES} />}>
      <Msg>{err}</Msg>
      {d && !d.ready.sources && <Banner tone="amber" icon="alert" title="Enquiry sources aren’t being recorded yet.">Run <code>migration_v9.sql</code> in Supabase. Until then, enquiries show as “Not recorded”.</Banner>}
      {!d && !err ? <Loading rows={3} h={120} /> : d && (
        <div className="vs" style={{ '--g': '18px' }}>
          <div className="g4">
            <Stat icon="inbox" label="Enquiries" value={d.enquiries} foot={<>{d.quotes} quotes · {d.bookings} bookings · {d.messages} messages <Delta v={d.change?.enquiries} /></>} />
            <Stat icon="check" label="Paid orders" value={d.booked} tone="sage" foot={`of ${d.orders} orders started`} />
            <Stat icon="trend" label="Quote → deposit" value={d.conversion == null ? '—' : `${d.conversion}%`} tone="sky" foot={d.conversion == null ? 'no quote requests yet' : `${f.booked} of ${f.submitted} requests`} />
            <Stat icon="wallet" label="Collected" value={d.revenue} money foot={<>average order {d.aov ? naira(d.aov) : '—'} <Delta v={d.change?.revenue} /></>} tone="plum" />
          </div>

          <div className="g2" style={{ alignItems: 'start' }}>
            <Card title="Quote requests: the journey" big>
              {f.started === 0 ? <p className="mute">No quote requests in this period.</p> : <div className="vs" style={{ '--g': '12px' }}>{steps.map(([l, v], i) => <div key={l}><div className="hs"><span className="sp">{l}</span><b className="num">{v}</b>{i > 0 && steps[i - 1][1] > 0 && <span className="mute" style={{ fontSize: 12, width: 44, textAlign: 'right' }}>{Math.round((v / steps[i - 1][1]) * 100)}%</span>}</div><Bar value={v} max={f.started} tone={i === 3 ? 'var(--t-sage)' : 'var(--gold)'} /></div>)}</div>}
              <p className="mute" style={{ fontSize: 12.5, marginTop: 14 }}>The % shows how many made it from the step above. Unfinished requests are the ones to follow up.</p>
            </Card>
            <Card title="Enquiries by month" big>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', height: 130 }}>{d.trend.map((t) => <div key={t.month} style={{ flex: 1, textAlign: 'center' }}><div className="num" style={{ fontSize: 12, marginBottom: 4 }}>{t.enquiries}</div><div title={`${t.enquiries} enquiries, ${t.booked} paid`} style={{ height: `${Math.max(3, (t.enquiries / maxTrend) * 90)}px`, background: 'var(--gold)', borderRadius: '6px 6px 0 0', opacity: 0.85 }} /><div className="mute" style={{ fontSize: 11, marginTop: 6 }}>{new Date(`${t.month}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</div></div>)}</div>
            </Card>
          </div>

          <Card title="Where enquiries come from" big>
            {d.sources.length === 0 ? <Empty icon="inbox" title="No enquiries in this period" text="Quote requests, bookings and contact messages will be counted here by how people found you." /> : (
              <div style={{ overflowX: 'auto' }}><table className="tbl" style={{ width: '100%', minWidth: 560 }}>
                <thead><tr><th style={{ textAlign: 'left' }}>Source</th><th style={{ width: '30%' }}>Enquiries</th><th>Quotes</th><th>Paid</th><th>Quote → deposit</th><th style={{ textAlign: 'right' }}>Collected</th></tr></thead>
                <tbody>{d.sources.map((s) => <tr key={s.source}><td><b>{s.label}</b></td><td><div className="hs" style={{ '--g': '8px' }}><b className="num" style={{ width: 28 }}>{s.enquiries}</b><div className="sp"><Bar value={s.enquiries} max={maxSrc} /></div></div></td><td className="num tc">{s.quotes}</td><td className="num tc">{s.booked}</td><td className="num tc">{s.conversion == null ? '—' : `${s.conversion}%`}</td><td className="num" style={{ textAlign: 'right' }}>{naira(s.revenue)}</td></tr>)}</tbody>
              </table></div>)}
            <p className="mute" style={{ fontSize: 12.5, marginTop: 12 }}>A source is the place a visitor first came from (a link you shared, or the site that sent them). “Not recorded” means they came before this was switched on, or you added the order yourself.</p>
          </Card>

          <Card title="What sells" big>
            {d.products.length === 0 ? <p className="mute">No orders in this period.</p> : <div className="vs" style={{ '--g': '12px' }}>{d.products.map((p) => <div key={p.name}><div className="hs wrapx" style={{ '--g': '8px' }}><b className="sp">{p.name}</b><span className="mute" style={{ fontSize: 13 }}>{p.orders} order{p.orders === 1 ? '' : 's'} · {p.conversion ?? 0}% paid</span><b className="num">{naira(p.revenue)}</b>{p.share != null && <span className="mute" style={{ fontSize: 12, width: 44, textAlign: 'right' }}>{p.share}%</span>}</div><Bar value={p.revenue} max={maxProd} tone="var(--t-plum)" /></div>)}</div>}
          </Card>

          <div className="g2" style={{ alignItems: 'start' }}>
            {[['silhouette', 'Silhouettes'], ['fabric', 'Fabrics'], ['occasion', 'Occasions']].map(([k, label]) => (
              <Card key={k} title={`${label}: asked for vs ordered`} big>
                {d.demand[k].length === 0 && d.sold[k].length === 0 ? <p className="mute">Nothing yet.</p> : <div className="g2" style={{ '--g': '16px' }}>
                  {[['Asked for', d.demand[k]], ['Ordered', d.sold[k]]].map(([h, rows]) => <div key={h}><div className="mute" style={{ fontSize: 12.5, marginBottom: 8 }}>{h}</div>{rows.length === 0 ? <span className="mute">—</span> : rows.map((r) => <div key={r.name} className="hs" style={{ marginBottom: 6 }}><span className="sp" style={{ fontSize: 14 }}>{r.name}</span><b className="num">{r.count}</b></div>)}</div>)}
                </div>}
              </Card>))}
          </div>
        </div>)}
    </Page>
  )
}
