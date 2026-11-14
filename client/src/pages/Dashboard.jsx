import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import Split from '../components/Split'
import Pipeline from '../components/Pipeline'
import Reveal from '../components/Reveal'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { MEASURE_FIELDS } from '../lib/constants'
import { naira } from '../lib/format'

function GiftApply({ order, onDone }) {
  const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('')
  async function apply() {
    setErr(''); setMsg('')
    try { const r = await api('/gift-cards/redeem', { method: 'POST', body: { code, order_id: order.id } }); setMsg(`${naira(r.applied_ngn)} applied from your gift card.`); setCode(''); onDone() } catch (e) { setErr(e.message) }
  }
  return (
    <div className="row" style={{ marginTop: 20, gap: 12, alignItems: 'flex-end' }}>
      <label className="field" style={{ maxWidth: 280 }}><span>Gift card code</span><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ELLA-XXXXXX-XXXXXX" /></label>
      <button className="btn" disabled={!code.trim()} onClick={apply}>Apply</button>
      {msg && <span style={{ color: '#8fc9a0' }}>{msg}</span>}{err && <span className="err">{err}</span>}
    </div>
  )
}

function Orders() {
  const [orders, setOrders] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { api('/orders').then(setOrders).catch(() => setOrders([])) }, [])
  async function pay(o) {
    setErr('')
    try { window.location.href = (await api('/payments/initialize', { method: 'POST', body: { order_id: o.id } })).authorization_url }
    catch (e) { setErr(e.message) }
  }
  if (!orders) return <p className="muted">Loading…</p>
  if (!orders.length) return <p className="muted">No orders yet. <Link to="/shop" style={{ textDecoration: 'underline' }}>Browse the shop</Link> or <Link to="/custom-order" style={{ textDecoration: 'underline' }}>start a custom order</Link>.</p>
  return (
    <>
      {err && <p className="err" style={{ marginBottom: 16 }}>{err}</p>}
      {orders.map((o) => {
        const total = Number(o.total_ngn || 0), paid = Number(o.paid_ngn || 0), due = total - paid
        return (
          <Reveal key={o.id}>
            <div className="panel" style={{ marginBottom: 24 }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 40 }}>
                <div>
                  <p className="kicker" style={{ marginBottom: 10 }}>{o.type === 'custom' ? 'Custom order' : 'Ready-to-wear'} · {o.id.slice(0, 8)}</p>
                  <p className="h3">{o.products?.name || (o.details?.silhouette ? `${o.details.silhouette} · ${o.details.fabric}` : 'Custom piece')}</p>
                  <p className="muted" style={{ marginTop: 6, textTransform: 'capitalize' }}>{String(o.status).replace('_', ' ')}</p>
                </div>
                <div style={{ textAlign: 'right' }}><p className="kicker" style={{ marginBottom: 10 }}>Currently</p><p className="h3">{o.stage}</p></div>
              </div>
              <Pipeline stage={o.stage} />
              <div style={{ marginTop: 36 }}>
                {total > 0 ? (
                  <>
                    <div className="kv"><span>Total</span><span>{naira(total)}</span></div>
                    <div className="kv"><span>Paid</span><span>{naira(paid)}</span></div>
                    {due > 0 && <div className="row" style={{ marginTop: 20 }}><button className="btn solid" onClick={() => pay(o)}>Pay {naira(due)}</button><span className="muted" style={{ fontSize: 13 }}>Secure payment by Paystack (charged in NGN)</span></div>}
                    {due > 0 && <GiftApply order={o} onDone={() => api('/orders').then(setOrders)} />}
                  </>
                ) : <p className="muted">We’ll send you a quote once we’ve reviewed your request.</p>}
              </div>
            </div>
          </Reveal>
        )
      })}
    </>
  )
}

function Fittings() {
  const [fit, setFit] = useState(null)
  const [media, setMedia] = useState(null)
  useEffect(() => { api('/me/fittings').then(setFit).catch(() => setFit([])); api('/me/media').then(setMedia).catch(() => setMedia([])) }, [])
  return (
    <div style={{ display: 'grid', gap: 64 }}>
      <div>
        <p className="kicker" style={{ marginBottom: 20 }}>Upcoming appointments</p>
        {!fit ? <p className="muted">Loading…</p> : fit.length === 0 ? <p className="muted">No upcoming appointments. <Link to="/booking" style={{ textDecoration: 'underline' }}>Book one</Link> while signed in and it will appear here.</p> :
          fit.map((b) => <div className="kv" key={b.id}><span>{b.type}</span><span>{new Date(`${b.date}T00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · {b.slot}</span></div>)}
      </div>
      <div>
        <p className="kicker" style={{ marginBottom: 20 }}>Fitting media</p>
        {!media ? <p className="muted">Loading…</p> : media.length === 0 ? <p className="muted">Photos and videos from your fittings will appear here.</p> : (
          <div className="media-grid">{media.map((m) => m.kind === 'video' ? <video key={m.id} src={m.url} controls preload="metadata" /> : <a key={m.id} href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt={m.caption || 'Fitting'} /></a>)}</div>
        )}
      </div>
    </div>
  )
}

function Receipts() {
  const [list, setList] = useState(null)
  useEffect(() => { api('/payments/mine').then(setList).catch(() => setList([])) }, [])
  if (!list) return <p className="muted">Loading…</p>
  if (!list.length) return <p className="muted">No payments yet.</p>
  return list.map((p) => (
    <div className="kv" key={p.id}>
      <span>{new Date(p.paid_at).toLocaleDateString()} · {p.kind === 'gift_card' ? 'Gift card' : 'Order'} · {p.reference}</span>
      <span>{naira(p.amount_ngn)} · <Link to={`/receipt/${p.reference}`} style={{ textDecoration: 'underline' }}>Receipt</Link></span>
    </div>
  ))
}

function Measurements() {
  const [list, setList] = useState([])
  const [m, setM] = useState({})
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const load = () => api('/measurements').then(setList).catch(() => {})
  useEffect(() => { load() }, [])
  async function save() {
    setErr('')
    try { await api('/measurements', { method: 'POST', body: { name: name || 'My measurements', values: m } }); setM({}); setName(''); load() } catch (e) { setErr(e.message) }
  }
  return (
    <div className="split">
      <div>
        <p className="kicker" style={{ marginBottom: 20 }}>Add a profile</p>
        <div className="row" style={{ gap: 28 }}>
          <label className="field" style={{ flex: '1 1 100%' }}><span>Profile name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
          {MEASURE_FIELDS.map((k) => <label className="field" key={k} style={{ flex: '1 1 140px' }}><span>{k} (cm)</span><input inputMode="decimal" value={m[k] || ''} onChange={(e) => setM({ ...m, [k]: e.target.value })} /></label>)}
        </div>
        {err && <p className="err" style={{ marginTop: 16 }}>{err}</p>}
        <div style={{ marginTop: 32 }}><button className="btn solid" onClick={save}>Save measurements</button></div>
      </div>
      <div>
        <p className="kicker" style={{ marginBottom: 20 }}>Saved</p>
        {list.length === 0 && <p className="muted">Nothing saved yet.</p>}
        {list.map((s) => (
          <details key={s.id}><summary>{s.name} · {new Date(s.created_at).toLocaleDateString()}</summary>
            <div>{Object.entries(s.values).map(([k, v]) => <div className="kv" key={k}><span>{k}</span><span>{v} cm</span></div>)}</div></details>
        ))}
      </div>
    </div>
  )
}

const TABS = { Orders, Fittings, Receipts, Measurements }

export default function Dashboard() {
  const { profile, signOut, isAdmin } = useAuth()
  const [tab, setTab] = useState('Orders')
  const T = TABS[tab]
  return (
    <section className="sec top">
      <div className="wrap">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div><p className="kicker">Client dashboard</p><Split as="h1" className="h2" text={`Welcome back${profile?.full_name ? `, *${profile.full_name.split(' ')[0]}*` : ''}`} /></div>
          <div className="row">{isAdmin && <Link className="btn" to="/admin">Studio admin</Link>}<button className="btn" onClick={signOut}>Sign out</button></div>
        </div>
        <div className="bar"><div className="tabs">
          {Object.keys(TABS).map((t) => <button key={t} className={`tab ${t === tab ? 'on' : ''}`} onClick={() => setTab(t)}>{t}{t === tab && <motion.i layoutId="dash-tab" className="tab-ul" />}</button>)}
        </div></div>
        <T />
      </div>
    </section>
  )
}
