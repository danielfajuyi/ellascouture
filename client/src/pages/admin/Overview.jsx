import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'
import { Page, Kpi, Badge } from '../../components/admin/Ui'

export default function Overview() {
  const [s, setS] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { api('/admin/stats').then(setS).catch((e) => setErr(e.message)) }, [])
  return (
    <Page kicker={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} title="Overview" actions={<Link className="btn" to="/admin/finance">Add finance entry</Link>}>
      {err && <p className="err">{err}</p>}
      {!s ? <p className="muted">Loading…</p> : (
        <>
          <div className="kpis">
            <Kpi label="New requests" value={s.requests} sub="waiting for a quote" />
            <Kpi label="Awaiting payment" value={s.awaitingPayment} />
            <Kpi label="Active orders" value={s.active} />
            <Kpi label="Low stock items" value={s.lowStock} sub="at or below reorder level" />
            <Kpi label="Appointments" value={s.bookings7} sub="next 7 days" />
          </div>
          <div className="kpis">
            <Kpi label="Income, this month" value={naira(s.income)} />
            <Kpi label="Expenses, this month" value={naira(s.expenses)} />
            <Kpi label="Net profit" value={naira(s.net)} />
          </div>
          <p className="kicker" style={{ margin: '40px 0 16px' }}>Latest orders</p>
          <div className="scroll-x"><table className="tbl">
            <thead><tr><th>Order</th><th>Client</th><th>Piece</th><th>Stage</th><th>Status</th></tr></thead>
            <tbody>{s.recent.map((o) => <tr key={o.id}><td>{o.id.slice(0, 8)}</td><td>{o.profiles?.full_name || '—'}</td><td>{o.products?.name || (o.type === 'custom' ? 'Custom piece' : '—')}</td><td>{o.stage}</td><td><Badge s={o.status} /></td></tr>)}</tbody>
          </table></div>
          {s.recent.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No orders yet.</p>}
        </>
      )}
    </Page>
  )
}
