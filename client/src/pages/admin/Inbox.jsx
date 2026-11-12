import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'
import { Page, Badge, Tabs } from '../../components/admin/Ui'

function Bookings() {
  const [rows, setRows] = useState([]); const [err, setErr] = useState('')
  const load = () => api('/admin/bookings').then(setRows).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const set = async (id, status) => { try { await api(`/admin/bookings/${id}`, { method: 'PATCH', body: { status } }); load() } catch (e) { setErr(e.message) } }
  return (<>{err && <p className="err">{err}</p>}<div className="scroll-x"><table className="tbl">
    <thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Client</th><th>Contact</th><th>Status</th></tr></thead>
    <tbody>{rows.map((b) => <tr key={b.id}><td>{b.date}</td><td>{b.slot}</td><td>{b.type}</td><td>{b.name}</td><td>{b.phone || b.email}</td>
      <td><select value={b.status} onChange={(e) => set(b.id, e.target.value)} style={{ fontSize: 14, padding: '6px 0' }}>{['booked', 'confirmed', 'completed', 'cancelled'].map((s) => <option key={s}>{s}</option>)}</select></td></tr>)}</tbody>
  </table></div>{rows.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No bookings yet.</p>}</>)
}

function Messages() {
  const [rows, setRows] = useState([])
  useEffect(() => { api('/admin/contact-messages').then(setRows).catch(() => {}) }, [])
  return (<div>{rows.map((m) => (
    <div className="panel" key={m.id} style={{ marginBottom: 16 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>{m.name || 'Anonymous'} · {m.subject}</b><span className="muted">{new Date(m.created_at).toLocaleString()}</span></div>
      <p style={{ margin: '12px 0' }}>{m.message}</p>
      <div className="row" style={{ gap: 16 }}>{m.email && <a href={`mailto:${m.email}`} className="pill">Reply by email</a>}{m.phone && <a href={`tel:${m.phone}`} className="pill">Call {m.phone}</a>}</div>
    </div>))}{rows.length === 0 && <p className="muted">No messages yet.</p>}</div>)
}

function GiftCards() {
  const [rows, setRows] = useState([]); const [err, setErr] = useState('')
  const load = () => api('/admin/gift-cards').then(setRows).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const act = async (id, what) => { setErr(''); try { await api(`/admin/gift-cards/${id}/${what}`, { method: 'POST' }); load() } catch (e) { setErr(e.message) } }
  return (<>{err && <p className="err">{err}</p>}<div className="scroll-x"><table className="tbl">
    <thead><tr><th>Code</th><th>Amount</th><th>Balance</th><th>Recipient</th><th>Status</th><th></th></tr></thead>
    <tbody>{rows.map((g) => <tr key={g.id}><td>{g.code}</td><td>{naira(g.amount_ngn)}</td><td>{naira(g.balance_ngn)}</td><td>{g.recipient_name} {g.recipient_contact}</td><td><Badge s={g.status} /></td>
      <td><div className="row" style={{ gap: 8 }}>{g.status === 'pending' && <button className="pill" onClick={() => act(g.id, 'activate')}>Mark paid / activate</button>}{g.status !== 'void' && <button className="pill" onClick={() => act(g.id, 'void')}>Void</button>}</div></td></tr>)}</tbody>
  </table></div>{rows.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No gift cards yet.</p>}</>)
}

const TABS = { Bookings, 'Contact messages': Messages, 'Gift cards': GiftCards }
export default function Inbox() {
  const [tab, setTab] = useState('Bookings')
  const T = TABS[tab]
  return <Page kicker="Appointments, enquiries and gift cards" title="Inbox"><Tabs items={Object.keys(TABS)} value={tab} onChange={setTab} /><T /></Page>
}
