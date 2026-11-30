import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Spark, TrendBars } from '../../components/ui/Charts'
import { Avatar, Btn, Card, Chip, CountUp, Empty, Loading, Page, Stat } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../lib/api'
import { STAGES } from '../../lib/constants'
import { fmtDate, first, greeting, naira, waLink } from '../../lib/format'
import { orderNo, orderTitle } from '../../lib/orders'
import { DueChip, OrderCard, OrderChips } from './parts'

const PERIODS = [['today', 'Today'], ['week', 'This week'], ['7d', 'Last 7 days'], ['month', 'This month'], ['year', 'This year'], ['all', 'All time']]

function Checklist({ s }) {
  const items = [['business', 'Add your business details', '/admin/settings'], ['invoice', 'Set up invoices & bank details', '/admin/settings?tab=invoice'], ['product', 'Add your first product', '/admin/products'], ['team', 'Add a team member', '/admin/team'], ['customer', 'Add a customer', '/admin/customers?new=1'], ['order', 'Create an order', '/admin/orders?new=1']]
  const done = items.filter(([k]) => s[k]).length
  if (done === items.length) return null
  return (
    <Card title="Get set up" action={<Chip tone="t-gold">{done}/{items.length}</Chip>}>
      <div className="progress-steps" style={{ marginBottom: 12 }}>{items.map(([k], i) => <i key={k} className={s[k] ? 'on' : ''} />)}</div>
      <div className="checklist">{items.map(([k, t, to]) => <Link key={k} to={to} className={`ck ${s[k] ? 'done' : ''}`}><i><Icon n="check" /></i><span className="sp">{t}</span>{!s[k] && <Icon n="chev-r" size={16} />}</Link>)}</div>
    </Card>
  )
}


// A tailor's home: only their own work. No prices, no customer contact details.
function TailorHome({ d, name, nav }) {
  return (
    <Page kicker={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} title={<>{greeting()}, <em>{first(name) || 'there'}</em></>}>
      <div className="g4" style={{ marginBottom: 20 }}>
        <Stat icon="orders" tone="sky" label="Assigned to you" value={d.assigned} onClick={() => nav('/admin/orders')} />
        <Stat icon="clock" tone="amber" label="Due this week" value={d.dueThisWeek} onClick={() => nav('/admin/orders')} />
        <Stat icon="alert" tone={d.overdue ? 'rose' : 'sage'} label="Overdue" value={d.overdue} foot={d.overdue ? 'Needs attention' : 'On track'} />
        <Stat icon="bag" tone="sage" label="Ready" value={d.ready} foot="Finished pieces" />
      </div>
      <div className="g-main">
        <Card title="Your work, by deadline" big action={<Link className="link" to="/admin/orders">All</Link>}>
          {d.work.length === 0 ? <Empty icon="scissors" title="Nothing assigned yet" text="When the studio assigns you a piece, it appears here." /> : <div className="vs">{d.work.map((o) => <OrderCard key={o.id} o={o} onOpen={() => nav(`/admin/orders?o=${o.id}`)} />)}</div>}
        </Card>
        <div className="vs" style={{ '--g': '16px' }}>
          <Card title="Your tasks" big action={<Link className="link" to="/admin/team">All</Link>}>
            {d.tasks.length === 0 ? <p className="mute">No open tasks.</p> : d.tasks.slice(0, 6).map((t) => <div key={t.id} className="li"><span className="av sm" style={{ '--c': 'var(--t-sky)' }}><Icon n="scissors" size={14} /></span><div className="t"><b>{t.title || t.milestone}</b><span>{t.orders ? orderNo(t.orders) : 'General'}{t.due_date ? ` · due ${fmtDate(t.due_date, { day: 'numeric', month: 'short' })}` : ''}</span></div></div>)}
          </Card>
          <Card title="Your pipeline" big><div className="vs" style={{ '--g': '10px' }}>{STAGES.map((s) => <div key={s} className="hs" style={{ fontSize: 13.5 }}><span style={{ width: 112 }} className="mute2 ellip">{s}</span><div className="bar-track sp"><i style={{ width: `${((d.pipeline[s] || 0) / Math.max(1, ...Object.values(d.pipeline))) * 100}%` }} /></div><b style={{ width: 20, textAlign: 'right' }}>{d.pipeline[s] || 0}</b></div>)}</div></Card>
        </div>
      </div>
    </Page>
  )
}

export default function Dashboard() {
  const { profile, can } = useAuth(), nav = useNavigate()
  const [fu, setFu] = useState(null)
  useEffect(() => { if (can('followups')) api('/admin/followups').then(setFu).catch(() => {}) }, [])
  const [period, setPeriod] = useState(() => localStorage.getItem('ellas-period') || 'month')
  const [d, setD] = useState(null), [err, setErr] = useState('')
  useEffect(() => { localStorage.setItem('ellas-period', period); api(`/admin/dashboard?period=${period}`).then((x) => { setD(x); setErr('') }).catch((e) => setErr(e.message)) }, [period])
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  if (!d) return <Page kicker={today} title={err ? 'Dashboard' : <>{greeting()}, <em>{first(profile?.full_name) || 'Ella'}</em></>}>{err ? <div className="msg" style={{ '--c': 'var(--t-rose)' }}><Icon n="alert" />{err}</div> : <Loading rows={3} h={150} />}</Page>
  if (d.lite) return <TailorHome d={d} name={profile?.full_name} nav={nav} />
  const hidden = Boolean(d.finance_hidden)
  const maxPipe = Math.max(1, ...Object.values(d.pipeline))
  return (
    <Page>
      <div className="g-main" style={{ marginBottom: 16 }}>
        <section className="hero-card">
          <div className="ruler" />
          <p style={{ fontSize: 12, letterSpacing: '.22em', textTransform: 'uppercase', color: 'rgba(243,236,223,.6)', fontWeight: 700, marginTop: 18 }}>{today}</p>
          <h2>{greeting()}, <em>{first(profile?.full_name) || 'Ella'}</em></h2>
          {!hidden && <div className="chip-row" style={{ marginTop: 18 }}>{PERIODS.map(([k, l]) => <button key={k} className={`hchip ${period === k ? 'on' : ''}`} onClick={() => setPeriod(k)}>{l}</button>)}</div>}
          <div className="hero-money"><CountUp value={hidden ? d.outstanding : d.income} /></div>
          <p style={{ color: 'rgba(243,236,223,.62)', fontSize: 14 }}>{hidden ? 'still to collect across all orders' : `collected · ${PERIODS.find(([k]) => k === period)?.[1].toLowerCase()}`}</p>
          <div className="hero-mini">
            {hidden ? <>
              <div><small>Active orders</small><b>{d.active}</b></div><div><small>Due this week</small><b>{d.dueThisWeek}</b></div><div><small>New requests</small><b>{d.requests}</b></div>
            </> : <>
              <div><small>Expenses</small><b className="num">{naira(d.expenses)}</b></div>
              <div><small>Net income</small><b className="num" style={{ color: d.net < 0 ? '#F09C88' : '#BFE3C7' }}>{naira(d.net)}</b></div>
              <div><small>New requests</small><b>{d.requests}</b></div>
            </>}
          </div>
          {!hidden && <div className="hero-spark"><Spark data={d.sparkline.map((x) => x.v)} stroke="#EBD9B4" height={110} /></div>}
        </section>

        <div className="g2" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
          <Stat icon="alert" tone="rose" label="Outstanding" value={d.outstanding} money foot="Unpaid across orders" onClick={() => nav('/admin/invoices?f=unpaid')} />
          <Stat icon="orders" tone="sky" label="Active orders" value={d.active} foot={`${d.awaitingPayment} awaiting payment`} onClick={() => nav('/admin/orders')} />
          <Stat icon="clock" tone="amber" label="Due this week" value={d.dueThisWeek} foot={d.overdue ? `${d.overdue} overdue` : 'None overdue'} onClick={() => nav('/admin/orders?f=due')} />
          <Stat icon="calendar" tone="plum" label="Today" value={d.bookingsToday.length} foot={d.bookingsToday.length ? 'appointments' : 'No appointments'} onClick={() => nav('/admin/schedule')} />
        </div>
      </div>

      <div className="g-main">
        <div className="vs" style={{ '--g': '16px' }}>
          {!hidden && <Card title="Revenue, last 6 months" big action={<div className="legend"><span><i style={{ background: 'var(--gold)' }} />Income</span><span><i style={{ background: 'var(--fg)', opacity: .3 }} />Expenses</span></div>}>
            <TrendBars data={d.trend} />
          </Card>}
          <Card title="Due soon" big action={<Link className="link" to="/admin/orders">All orders</Link>}>
            {d.dueSoon.length === 0 ? <Empty icon="clock" title="Nothing due in two weeks" text="Orders with a delivery date will show here." /> : d.dueSoon.map((o) => (
              <div key={o.id} className="li click" onClick={() => nav(`/admin/orders?o=${o.id}`)}><Avatar name={o.profiles?.full_name} /><div className="t"><b>{orderTitle(o)}</b><span>{orderNo(o)} · {o.profiles?.full_name} · {o.stage}</span></div><DueChip o={o} /></div>
            ))}
          </Card>
          <Card title="Recent orders" big action={<Btn size="sm" variant="soft" icon="plus" onClick={() => nav('/admin/orders?new=1')}>New</Btn>}>
            {d.recent.length === 0 ? <Empty icon="orders" title="No orders yet" text="Create your first order, or wait for a customer request." action={<Btn variant="gold" icon="plus" onClick={() => nav('/admin/orders?new=1')}>Create order</Btn>} /> : d.recent.map((o) => (
              <div key={o.id} className="li click" onClick={() => nav(`/admin/orders?o=${o.id}`)}><Avatar name={o.profiles?.full_name} /><div className="t"><b>{orderTitle(o)}</b><span>{orderNo(o)} · {o.profiles?.full_name || 'Customer'}</span></div><div className="hs hide-m" style={{ '--g': '6px' }}><OrderChips o={o} sm /></div><b className="num">{o.total_ngn ? naira(o.total_ngn) : '—'}</b></div>
            ))}
          </Card>
        </div>

        <div className="vs" style={{ '--g': '16px' }}>
          {fu && fu.counts.todo > 0 && (
            <Card title="Messages to send today" big action={<Link className="link" to="/admin/followups">Open ({fu.counts.todo})</Link>}>
              {fu.items.filter((i) => i.state === 'todo').slice(0, 4).map((i) => <div key={i.id} className="li click" onClick={() => nav('/admin/followups')}><Avatar name={i.client.name} size="sm" /><div className="t"><b>{i.title}</b><span>{i.detail}</span></div><Icon n="chev-r" size={16} /></div>)}
            </Card>
          )}
          {can('settings') && <Checklist s={d.setup} />}
          <Card title="Today’s agenda" big action={<Link className="link" to="/admin/schedule">Schedule</Link>}>
            {d.bookingsWeek.length === 0 ? <Empty icon="calendar" title="A quiet week" text="No appointments in the next 7 days." /> : d.bookingsWeek.slice(0, 5).map((b) => (
              <div key={b.id} className="li"><span className="av" style={{ '--c': 'var(--t-plum)', borderRadius: 14 }}><b style={{ fontSize: 12 }}>{b.slot}</b></span><div className="t"><b>{b.name}</b><span>{b.type} · {b.date === d.today ? 'Today' : fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>{b.phone && <a className="icon-bt" style={{ width: 36, height: 36 }} href={waLink(b.phone)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon n="whatsapp" size={17} /></a>}</div>
            ))}
          </Card>
          <Card title="Production pipeline" big>
            <div className="vs" style={{ '--g': '10px' }}>{STAGES.map((s) => (
              <div key={s} className="hs" style={{ fontSize: 13.5 }}><span style={{ width: 112 }} className="mute2 ellip">{s}</span><div className="bar-track sp"><i style={{ width: `${((d.pipeline[s] || 0) / maxPipe) * 100}%` }} /></div><b style={{ width: 20, textAlign: 'right' }}>{d.pipeline[s] || 0}</b></div>
            ))}</div>
          </Card>
          {d.lowStockItems.length > 0 && <Card title="Low stock" action={<Link className="link" to="/admin/inventory">Inventory</Link>}>{d.lowStockItems.map((m) => <div key={m.id} className="kv2"><span>{m.name}</span><span style={{ color: 'var(--t-rose)' }}>{m.stock} {m.unit} left</span></div>)}</Card>}
          {d.birthdays.length > 0 && <Card title="Birthdays coming up">{d.birthdays.map((p) => <div key={p.id} className="li click" onClick={() => nav(`/admin/customers/${p.id}`)}><span className="av sm" style={{ '--c': 'var(--t-plum)' }}><Icon n="cake" size={15} /></span><div className="t"><b>{p.full_name}</b><span>{p.in_days === 0 ? 'Today 🎉' : `in ${p.in_days} day${p.in_days > 1 ? 's' : ''}`}</span></div></div>)}</Card>}
        </div>
      </div>
    </Page>
  )
}
