import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import Thread from '../../components/ui/Thread'
import InvoicePaper from '../../components/InvoicePaper'
import { Modal } from '../../components/ui/Sheet'
import { Ring } from '../../components/ui/Charts'
import { Area, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, PayBar, Seg } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { STAGE_NOTE } from '../../lib/constants'
import { ago, fmtDate, naira } from '../../lib/format'
import { balance, dueInfo, isActive, lineItems, orderNo, orderTitle, payState, progressOf, statusChip } from '../../lib/orders'
import { useClient } from './ClientLayout'
import PaySheet from './PaySheet'
import EventTimeline from '../../components/EventTimeline'
import Moodboard from '../../components/Moodboard'

export function OrderList() {
  const { dash } = useClient(), nav = useNavigate(), [scope, setScope] = useState('active')
  if (!dash) return <Page><Loading /></Page>
  const list = dash.orders.filter((o) => (scope === 'active' ? isActive(o) : !isActive(o)))
  return (
    <Page kicker="Your pieces" title="Orders" actions={<><Seg id="co" value={scope} onChange={setScope} items={[['active', 'In progress'], ['past', 'Past']]} /><Btn as={Link} to="/custom-order" variant="gold" icon="plus">New design</Btn></>}>
      {list.length === 0 ? <Empty icon="orders" title={scope === 'active' ? 'No orders in progress' : 'No past orders'} text="Your commissioned pieces and purchases appear here." action={<Btn as={Link} to="/custom-order" variant="gold">Start a design</Btn>} /> : (
        <div className="g2">{list.map((o) => { const s = statusChip(o), p = payState(o), d = dueInfo(o); return (
          <Card key={o.id} className="hover" onClick={() => nav(`/dashboard/orders/${o.id}`)} tabIndex={0}>
            <div className="hs" style={{ alignItems: 'flex-start' }}><div className="sp"><span className="oc-code" style={{ font: '800 11.5px var(--sans)', letterSpacing: '.14em', color: 'var(--fg3)' }}>{orderNo(o)}</span><h3 className="serif" style={{ fontSize: 24, margin: '4px 0 10px' }}>{orderTitle(o)}</h3><div className="hs wrapx" style={{ '--g': '6px' }}><Chip tone={s.tone} dot>{s.label}</Chip>{o.status !== 'cancelled' && <Chip tone={p.tone}>{p.label}</Chip>}{d && <span className={`due ${d.tone}`}><Icon n="clock" />{d.label}</span>}</div></div><Ring pct={progressOf(o)} size={84} stroke={8} label={`${progressOf(o)}%`} /></div>
            {Number(o.total_ngn) > 0 && <div style={{ marginTop: 16 }}><div className="hs mute" style={{ fontSize: 13, marginBottom: 6 }}><span className="sp">{naira(o.paid_ngn)} of {naira(o.total_ngn)}</span>{balance(o) > 0 && <b style={{ color: 'var(--t-rose)' }}>{naira(balance(o))} due</b>}</div><PayBar total={Number(o.total_ngn)} paid={Number(o.paid_ngn)} /></div>}
          </Card>) })}</div>
      )}
    </Page>
  )
}

const AG = { quote: ['receipt', 'Review your quote'], design: ['sparkle', 'Approve your design'], contract: ['edit', 'Sign your agreement'] }
const AG_DONE = { agreed: 'Agreed', declined: 'Changes requested', expired: 'Expired' }

// "When is your event?" — the countdown works backwards from the answer.
function EventCard({ o, onSaved }) {
  const [d, setD] = useState(o.event_date || ''), [n, setN] = useState(o.event_name || ''), [edit, setEdit] = useState(!o.event_date), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const today = new Date().toISOString().slice(0, 10)
  const save = async () => { setBusy(true); setErr(''); try { await api(`/orders/${o.id}/event`, { method: 'PATCH', body: { event_date: d, event_name: n } }); setEdit(false); onSaved() } catch (e) { setErr(e.message) } setBusy(false) }
  if (o.event_date && !edit) return <Card title="Event countdown" big action={isActive(o) && <Btn size="sm" variant="ghost" icon="edit" onClick={() => setEdit(true)}>Change</Btn>}><EventTimeline timeline={o.timeline} eventName={o.event_name} /></Card>
  if (!isActive(o)) return null
  return (
    <Card title="When is your event?" big>
      <p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>Tell us the date and we’ll plan your fittings and delivery backwards from it, so everything is ready in time.</p>
      <div className="vs" style={{ '--g': '12px' }}>
        <Field label="Event date" type="date" min={today} value={d} onChange={(e) => setD(e.target.value)} />
        <Field label="What is it? (optional)" hint="My wedding, graduation…" value={n} maxLength={80} onChange={(e) => setN(e.target.value)} />
        <Msg>{err}</Msg>
        <div className="hs" style={{ '--g': '8px' }}><Btn variant="gold" busy={busy} disabled={!d} onClick={save}>Start my countdown</Btn>{o.event_date && <Btn variant="ghost" onClick={() => setEdit(false)}>Cancel</Btn>}</div>
      </div>
    </Card>
  )
}

// Love it? Order it again, or ask for an alteration, in two taps. Their saved measurements come along.
function RepeatCard({ o, onMade }) {
  const nav = useNavigate(), [kind, setKind] = useState(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const go = async () => {
    setBusy(true); setErr('')
    try { const r = await api(`/orders/${o.id}/repeat`, { method: 'POST', body: { kind, note } }); setKind(null); onMade?.(); nav(`/dashboard/orders/${r.id}`) } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <Card title="Love it?" big>
      <p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>Ask for the same piece again, or an adjustment to this one. We reuse your measurements, and the studio replies with a quote.</p>
      <div className="hs wrapx" style={{ '--g': '10px' }}><Btn variant="gold" icon="swap" onClick={() => { setKind('repeat'); setNote(''); setErr('') }}>Order this again</Btn><Btn icon="ruler" onClick={() => { setKind('alteration'); setNote(''); setErr('') }}>Request an alteration</Btn></div>
      <Modal open={!!kind} onClose={() => setKind(null)} title={kind === 'alteration' ? 'Request an alteration' : 'Order this again'} sub={o.items?.[0]?.name}
        foot={<><Btn variant="ghost" onClick={() => setKind(null)}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={kind === 'alteration' && note.trim().length < 5} onClick={go}>Send request</Btn></>}>
        <div className="vs" style={{ '--g': '12px' }}>
          <p style={{ fontSize: 14 }}>{kind === 'alteration' ? 'Tell us what needs adjusting and the studio will quote and book it.' : 'We’ll copy this piece and your latest measurements. The studio will confirm the price and any changes with you.'}</p>
          <Area label={kind === 'alteration' ? 'What needs adjusting?' : 'Anything different this time? (optional)'} value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} hint={kind === 'alteration' ? 'Take in the waist by 2 cm, shorten the hem…' : 'A different colour, longer sleeves…'} />
          <Msg>{err}</Msg>
        </div>
      </Modal>
    </Card>
  )
}

export function OrderDetail() {
  const { id } = useParams(), nav = useNavigate(), { reload } = useClient(), [o, setO] = useState(null), [err, setErr] = useState(''), [pay, setPay] = useState(null), [inv, setInv] = useState(null), [zoom, setZoom] = useState(null)
  const load = () => api(`/orders/${id}`).then(setO).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [id])
  if (err) return <Page><Msg>{err}</Msg></Page>
  if (!o) return <Page><Loading rows={3} h={150} /></Page>
  const due = balance(o), d = dueInfo(o), items = lineItems(o)
  const dates = Object.fromEntries((o.events || []).filter((e) => e.kind === 'stage').map((e) => [e.title.replace('Moved to ', ''), e.created_at]).reverse())
  const openInvoice = async () => setInv(await api(`/orders/${o.id}/invoice`).catch(() => null))
  return (
    <Page back={<Link className="back" to="/dashboard/orders"><Icon n="arrow-l" size={16} />All orders</Link>}>
      <header className="pg-head"><div><p className="pg-kick">{orderNo(o)} · Placed {fmtDate(o.created_at.slice(0, 10))}</p><h1 className="pg-title">{orderTitle(o)}</h1><div className="hs wrapx" style={{ marginTop: 12, '--g': '8px' }}><Chip tone={statusChip(o).tone} dot>{statusChip(o).label}</Chip>{d && <span className={`due ${d.tone}`}><Icon n="clock" />{d.label}</span>}{o.due_date && <span className="mute" style={{ fontSize: 13 }}>Delivery {fmtDate(o.due_date)}</span>}</div></div>
        <div className="pg-actions">{Number(o.total_ngn) > 0 && <Btn icon="receipt" onClick={openInvoice}>Invoice</Btn>}{due > 0 && Number(o.total_ngn) > 0 && <Btn variant="gold" icon="card" onClick={() => setPay(o)}>Pay {naira(due)}</Btn>}</div></header>
      <div className="g-main">
        <div className="vs" style={{ '--g': '16px' }}>
          {(o.agreements || []).filter((a) => a.status === 'pending').map((a) => <Card key={a.id} className="hover" onClick={() => nav(`/dashboard/agreements/${a.id}`)}><div className="hs"><span className="stat-ic" style={{ '--c': 'var(--t-amber)' }}><Icon n={AG[a.kind][0]} /></span><div className="t sp"><b>{AG[a.kind][1]}</b><span className="mute" style={{ display: 'block', fontSize: 13.5 }}>{a.kind === 'quote' && a.summary ? `${naira(a.summary.total_ngn)} · deposit ${naira(a.summary.deposit_ngn)}` : 'Waiting for your answer'}</span></div><Icon n="chev-r" size={18} /></div></Card>)}
          {o.status !== 'cancelled' && <EventCard o={o} onSaved={() => { load(); reload() }} />}
          {o.status === 'completed' && <RepeatCard o={o} onMade={reload} />}
          {o.status !== 'cancelled' && <Card title="Moodboard" big><Moodboard orderId={o.id} /></Card>}
          {o.status === 'completed' && o.share_token && <Card className="hover" onClick={() => window.open(`/review/${o.share_token}`, '_blank')}><div className="hs"><span className="stat-ic" style={{ '--c': 'var(--t-gold)' }}><Icon n="star" /></span><div className="t sp"><b>How was your piece?</b><span className="mute" style={{ display: 'block', fontSize: 13.5 }}>Share a few words. It helps other clients find us.</span></div><Icon n="chev-r" size={18} /></div></Card>}
          <Card title="Progress" big><Thread stage={o.stage} vertical dates={dates} complete={o.status === 'completed'} /><p className="mute" style={{ marginTop: 4, fontSize: 14 }}>{STAGE_NOTE[o.stage]}</p></Card>
          {o.media.length > 0 && <Card title="Fitting media vault" big><div className="media-grid">{o.media.map((m) => <div key={m.id} onClick={() => m.kind !== 'video' && setZoom(m.url)} style={{ cursor: 'zoom-in' }}>{m.kind === 'video' ? <video src={m.url} controls preload="metadata" /> : <img src={m.url} alt="Fitting" />}</div>)}</div></Card>}
          <Card title="Activity" big>{o.events.length === 0 ? <p className="mute">Updates will appear here as your piece progresses.</p> : <div className="tl">{o.events.map((e) => <div className="tl-i" key={e.id}><div><b>{e.title}</b><span>{e.detail && `${e.detail} · `}{ago(e.created_at)}</span></div></div>)}</div>}</Card>
        </div>
        <div className="vs" style={{ '--g': '16px' }}>
          <Card title="Items" big>{items.map((i, k) => <div key={k} className="kv2"><span>{i.qty > 1 ? `${i.qty} × ` : ''}{i.name}{(i.fabric || i.colour) && <><br /><small className="mute">{[i.fabric, i.colour].filter(Boolean).join(' · ')}</small></>}</span><span className="num">{i.price ? naira(i.price * i.qty) : '—'}</span></div>)}
            {Number(o.total_ngn) > 0 && <><div className="divider" /><div className="kv2"><span>Total</span><b className="num">{naira(o.total_ngn)}</b></div><div className="kv2"><span>Paid</span><span className="num">{naira(o.paid_ngn)}</span></div><div className="kv2"><span>Balance</span><b className="num" style={{ color: due ? 'var(--t-rose)' : 'var(--t-sage)' }}>{naira(due)}</b></div><PayBar total={Number(o.total_ngn)} paid={Number(o.paid_ngn)} /></>}
            {Number(o.total_ngn) === 0 && <p className="mute" style={{ fontSize: 13.5 }}>Your quote is being prepared. We’ll notify you as soon as it’s ready.</p>}</Card>
          {Object.values(o.details || {}).some(Boolean) && <Card title="Your design brief" big>{Object.entries(o.details).filter(([, v]) => v).map(([k, v]) => <div className="kv2" key={k}><span style={{ textTransform: 'capitalize' }}>{k}</span><span>{String(v)}</span></div>)}</Card>}
          {(o.agreements || []).filter((a) => a.status !== 'pending').length > 0 && <Card title="Agreements" big>{o.agreements.filter((a) => a.status !== 'pending').map((a) => <div key={a.id} className="kv2"><span>{a.title}<br /><Link className="link" style={{ fontSize: 12.5 }} to={`/dashboard/agreements/${a.id}`}>{a.status === 'agreed' ? 'View' : 'Open'}</Link></span><Chip sm tone={a.status === 'agreed' ? 't-sage' : 't-mute'}>{AG_DONE[a.status] || a.status}</Chip></div>)}</Card>}
          {o.payments.length > 0 && <Card title="Payments" big>{o.payments.map((p) => <div key={p.reference} className="kv2"><span>{fmtDate(String(p.paid_at).slice(0, 10))}<br /><Link className="link" style={{ fontSize: 12.5 }} to={`/receipt/${p.reference}`}>Receipt</Link></span><span className="num">{naira(p.amount_ngn)}</span></div>)}</Card>}
        </div>
      </div>
      <PaySheet order={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); load(); reload() }} />
      <Modal open={!!inv} onClose={() => setInv(null)} title="Invoice" sub={inv?.number} foot={inv && <Btn variant="pri" icon="print" onClick={() => window.open(`${location.origin}/invoice/${inv.share_token}`, '_blank')}>Open / print</Btn>}>{inv && <InvoicePaper inv={inv} />}</Modal>
      <Modal open={!!zoom} onClose={() => setZoom(null)} title="Fitting photo">{zoom && <img src={zoom} alt="" style={{ width: '100%', borderRadius: 14 }} />}</Modal>
    </Page>
  )
}
