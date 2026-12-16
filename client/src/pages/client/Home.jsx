import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import Thread from '../../components/ui/Thread'
import { Ring } from '../../components/ui/Charts'
import { Btn, Card, Chip, CountUp, Empty, Loading, Page, PayBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { STAGE_NOTE } from '../../lib/constants'
import { downloadIcs, first, fmtDate, fmtDay, greeting, naira } from '../../lib/format'
import { balance, dueInfo, isActive, orderNo, orderTitle, progressOf } from '../../lib/orders'
import { useClient } from './ClientLayout'
import PaySheet from './PaySheet'
import EventTimeline from '../../components/EventTimeline'
import InstallCard from '../../components/InstallCard'

export default function Home() {
  const { profile } = useAuth(), { dash, reload, err } = useClient(), nav = useNavigate(), toast = useToast()
  const [i, setI] = useState(0), [pay, setPay] = useState(null)
  if (!dash) return <Page>{err ? <p className="mute">{err}</p> : <Loading rows={3} h={160} />}</Page>
  const active = dash.orders.filter(isActive), o = active[Math.min(i, active.length - 1)]
  const owed = dash.orders.filter((x) => x.status !== 'cancelled').reduce((s, x) => s + balance(x), 0)
  const appt = dash.appointments[0], due = o && dueInfo(o)
  const art = o && dash.media.find((m) => m.order_id === o.id && m.kind !== 'video')?.url
  const cancel = async (b) => { if (!confirm('Cancel this appointment?')) return; try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); toast('Appointment cancelled'); reload() } catch (e) { toast(e.message, { tone: 'rose' }) } }

  return (
    <Page>
      <header className="pg-head" style={{ marginBottom: 22 }}><div><p className="pg-kick">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1 className="cl-greet" style={{ marginTop: 8 }}>{greeting()}, <em>{first(profile?.full_name) || 'lovely'}</em></h1></div></header>

      <div style={{ marginBottom: 18 }}><InstallCard /></div>
      {(dash.waiting || []).length > 0 && <div className="vs" style={{ '--g': '10px', marginBottom: 18 }}>{dash.waiting.map((a) => <Card key={a.id} className="hover" onClick={() => nav(`/dashboard/agreements/${a.id}`)}><div className="hs"><span className="stat-ic" style={{ '--c': 'var(--t-amber)' }}><Icon n={a.kind === 'contract' ? 'edit' : a.kind === 'design' ? 'sparkle' : 'receipt'} /></span><div className="t sp"><b>{a.kind === 'contract' ? 'Please sign your agreement' : a.kind === 'design' ? 'Please approve your design' : 'Your quote is ready'}</b><span className="mute" style={{ display: 'block', fontSize: 13.5 }}>{a.order_code}</span></div><Icon n="chev-r" size={18} /></div></Card>)}</div>}
      {o?.timeline && <Card title="Event countdown" big className="hover" onClick={() => nav(`/dashboard/orders/${o.id}`)} style={{ marginBottom: 18 }}><EventTimeline timeline={o.timeline} eventName={o.event_name} compact /></Card>}

      <div className="cl-hero">
        {o ? (
          <section className="hero-card" style={{ padding: 'clamp(18px,2.6vw,30px)' }}>
            <div className="ruler" />
            <div className="hs wrapx" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <span style={{ font: '700 11px var(--sans)', letterSpacing: '.24em', textTransform: 'uppercase', color: 'rgba(243,236,223,.6)' }}>{active.length > 1 ? `Order ${Math.min(i, active.length - 1) + 1} of ${active.length}` : 'Your current order'}</span>
              {active.length > 1 && <div className="hs" style={{ '--g': '6px' }}>{active.map((x, k) => <button key={x.id} aria-label={`Order ${k + 1}`} onClick={() => setI(k)} style={{ width: k === i ? 26 : 8, height: 8, borderRadius: 8, border: 0, background: k === i ? 'var(--gold)' : 'rgba(240,234,224,.25)', cursor: 'pointer', transition: 'all .3s' }} />)}</div>}
            </div>
            <div className="hs wrapx" style={{ marginTop: 14, alignItems: 'center', gap: 20 }}>
              <div className="sp" style={{ minWidth: 220 }}>
                <p style={{ opacity: .6, fontSize: 12.5, letterSpacing: '.14em', fontWeight: 700 }}>{orderNo(o)}</p>
                <h2 style={{ marginTop: 6 }}>{orderTitle(o)}</h2>
                <div className="hs wrapx" style={{ '--g': '8px', marginTop: 12 }}><Chip tone="t-gold" solid>{o.status === 'requested' ? 'Awaiting quote' : o.stage}</Chip>{due && <span className={`due ${due.tone}`}><Icon n="clock" />{due.label}</span>}</div>
                <p style={{ marginTop: 12, color: 'rgba(243,236,223,.72)', fontSize: 14.5, maxWidth: '38ch' }}>{STAGE_NOTE[o.stage]}</p>
              </div>
              <div style={{ color: '#F3ECDF' }}><Ring pct={progressOf(o)} size={132} stroke={11} sub="complete" /></div>
            </div>
            <div style={{ margin: '24px 0 8px', color: '#F3ECDF' }}><Thread stage={o.stage} /></div>
            <div className="hs wrapx" style={{ marginTop: 14 }}>
              <Btn variant="soft" style={{ color: '#F3ECDF' }} as={Link} to={`/dashboard/orders/${o.id}`} iconRight="arrow-r">View details</Btn>
              {balance(o) > 0 && Number(o.total_ngn) > 0 && <Btn variant="gold" icon="card" onClick={() => setPay(o)}>Pay {naira(balance(o))}</Btn>}
            </div>
          </section>
        ) : (
          <section className="hero-card" style={{ display: 'grid', alignContent: 'center', minHeight: 320 }}>
            <div className="ruler" />
            <h2>Let’s create something <em>unforgettable</em></h2>
            <p style={{ color: 'rgba(243,236,223,.7)', margin: '12px 0 22px', maxWidth: '42ch' }}>You have no orders in progress. Start a custom design, browse ready-to-wear, or book a consultation.</p>
            <div className="hs wrapx"><Btn variant="gold" as={Link} to="/custom-order" icon="plus">Start a custom design</Btn><Btn variant="soft" style={{ color: '#F3ECDF' }} as={Link} to="/shop">Browse the shop</Btn></div>
          </section>
        )}

        <div className="vs" style={{ '--g': '16px', alignContent: 'start' }}>
          <Card className="stat" style={{ minHeight: 0 }}>
            <div className="card-t">{owed > 0 ? 'Balance due' : 'Payments'}</div>
            <div className="serif num" style={{ fontSize: 40, margin: '8px 0 4px', color: owed > 0 ? 'var(--t-rose)' : 'var(--t-sage)' }}>{owed > 0 ? <CountUp value={owed} /> : 'All settled'}</div>
            <p className="mute" style={{ fontSize: 13.5 }}>{owed > 0 ? 'Across your orders. Pay in full or in parts.' : 'Nothing owing. Thank you ✦'}</p>
            <div className="hs wrapx" style={{ marginTop: 12 }}>{owed > 0 && o && balance(o) > 0 && <Btn size="sm" variant="gold" onClick={() => setPay(o)}>Pay now</Btn>}<Btn size="sm" variant="soft" as={Link} to="/dashboard/payments">Invoices &amp; receipts</Btn></div>
          </Card>
          <Card>
            <div className="card-h"><h3 className="card-t">Next appointment</h3><Link className="link" to="/booking" style={{ fontSize: 13 }}>Book</Link></div>
            {appt ? <div className="hs" style={{ alignItems: 'flex-start' }}>
              <div className="av lg" style={{ borderRadius: 18, '--c': 'var(--t-plum)', flexDirection: 'column', lineHeight: 1 }}><b style={{ fontSize: 22 }}>{new Date(`${appt.date}T12:00`).getDate()}</b><small style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase' }}>{new Date(`${appt.date}T12:00`).toLocaleDateString(undefined, { month: 'short' })}</small></div>
              <div className="t sp"><b>{appt.type}</b><div className="mute" style={{ fontSize: 13.5 }}>{fmtDay(appt.date)} · {appt.slot}</div>
                <div className="hs wrapx" style={{ marginTop: 8, '--g': '6px' }}><Chip sm tone={appt.status === 'confirmed' ? 't-sage' : 't-amber'}>{appt.status}</Chip><button className="link" style={{ fontSize: 13 }} onClick={() => downloadIcs('appointment.ics', { title: `Ella’s Couture · ${appt.type}`, date: appt.date, time: appt.slot })}>Add to calendar</button><button className="link" style={{ fontSize: 13, color: 'var(--t-rose)' }} onClick={() => cancel(appt)}>Cancel</button></div></div></div>
              : <Empty icon="calendar" title="Nothing booked" text="Reserve a consultation or fitting." action={<Btn size="sm" variant="soft" as={Link} to="/booking">Book now</Btn>} />}
          </Card>
        </div>
      </div>

      {dash.media.length > 0 && <Card title="From your fittings" big style={{ marginTop: 16 }} action={<Link className="link" to="/dashboard/orders">All</Link>}><div className="media-grid">{dash.media.slice(0, 6).map((m) => <div key={m.id}>{m.kind === 'video' ? <video src={m.url} controls preload="metadata" /> : <img src={m.url} alt="Fitting" />}</div>)}</div></Card>}

      <div className="g4" style={{ marginTop: 16 }}>
        {[['plus', 'New custom design', 'Tell us your vision', '/custom-order'], ['calendar', 'Book a fitting', 'Pick a time', '/booking'], ['ruler', 'My measurements', 'View & update', '/dashboard/measurements'], ['gift', 'Gift a card', 'For someone special', '/gift-cards']].map(([ic, t, d, to]) => (
          <Link key={t} to={to} className="card hover pad" style={{ display: 'grid', gap: 10 }}><span className="stat-ic" style={{ '--c': 'var(--t-gold)' }}><Icon n={ic} /></span><b>{t}</b><span className="mute" style={{ fontSize: 13, marginTop: -6 }}>{d}</span></Link>
        ))}
      </div>
      <PaySheet order={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); reload() }} />
    </Page>
  )
}
