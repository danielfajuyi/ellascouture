import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Avatar, Btn, Card, Chip, Empty, Field, Msg, Page, Pickers, Select } from '../../components/ui/kit'
import RescheduleSheet from '../../components/RescheduleSheet'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { BOOKING_TYPES, SLOTS } from '../../lib/constants'
import { fmtDay, naira, ymd, waLink } from '../../lib/format'
import { orderNo, orderTitle } from '../../lib/orders'
import { CustomerSelect } from './parts'

const ST = { booked: ['Booked', 't-amber'], confirmed: ['Confirmed', 't-sage'], completed: ['Done', 't-mute'], cancelled: ['Cancelled', 't-rose'] }
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function Schedule() {
  const toast = useToast(), nav = useNavigate(), [sp, setSp] = useSearchParams(), { can } = useAuth(), book = can('schedule'), [moving, setMoving] = useState(null)
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d }), [sel, setSel] = useState(ymd(new Date()))
  const [data, setData] = useState({ bookings: [], due: [], tasks: [] }), [err, setErr] = useState('')
  const days = useMemo(() => { const s = new Date(month); s.setDate(1 - ((s.getDay() + 6) % 7)); return Array.from({ length: 42 }, (_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return d }) }, [month])
  const load = () => api(`/admin/schedule?from=${ymd(days[0])}&to=${ymd(days[41])}`).then((d) => { setData(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [month])
  const by = (arr, k) => arr.filter((x) => x[k] === sel)
  const dayEv = (s) => ({ b: data.bookings.filter((x) => x.date === s && x.status !== 'cancelled').length, o: data.due.filter((x) => x.due_date === s).length, t: data.tasks.filter((x) => x.due_date === s).length })
  const setStatus = async (b, status) => { try { await api(`/admin/bookings/${b.id}`, { method: 'PATCH', body: { status } }); toast(`Marked ${ST[status][0].toLowerCase()}`); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const todayS = ymd(new Date())
  const dayB = by(data.bookings, 'date'), dayO = by(data.due, 'due_date'), dayT = by(data.tasks, 'due_date')

  return (
    <Page kicker="Appointments & deadlines" title="Schedule" actions={book && <Btn variant="gold" icon="plus" onClick={() => setSp({ new: '1' }, { replace: true })}>Appointment</Btn>}>
      {err && <Msg>{err}</Msg>}
      <div className="g-main">
        <Card>
          <div className="hs" style={{ marginBottom: 16 }}>
            <h2 className="serif" style={{ fontSize: 26, flex: 1 }}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
            <button className="icon-bt" style={{ width: 38, height: 38 }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><Icon n="chev-l" size={18} /></button>
            <Btn size="sm" variant="soft" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(todayS) }}>Today</Btn>
            <button className="icon-bt" style={{ width: 38, height: 38 }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><Icon n="chev-r" size={18} /></button>
          </div>
          <div className="cal2">
            {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
            {days.map((d) => {
              const s = ymd(d), e = dayEv(s), n = e.b + e.o + e.t
              return (
                <button key={s} className={`cd ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${s === todayS ? 'today' : ''} ${s === sel ? 'sel' : ''}`} onClick={() => setSel(s)} aria-label={s}>
                  <b>{d.getDate()}</b>
                  <div className="dots">{e.b > 0 && <i style={{ '--c': 'var(--t-plum)' }} />}{e.o > 0 && <i style={{ '--c': 'var(--t-amber)' }} />}{e.t > 0 && <i style={{ '--c': 'var(--t-sky)' }} />}</div>
                  {n > 0 && <span className="cnt">{n} item{n > 1 ? 's' : ''}</span>}
                </button>
              )
            })}
          </div>
          <div className="legend" style={{ marginTop: 16 }}><span><i style={{ background: 'var(--t-plum)' }} />Appointments</span><span><i style={{ background: 'var(--t-amber)' }} />Orders due</span><span><i style={{ background: 'var(--t-sky)' }} />Tasks</span></div>
        </Card>

        <Card title={fmtDay(sel)} big>
          {dayB.length + dayO.length + dayT.length === 0 && <Empty icon="calendar" title="Nothing scheduled" text="A free day. Enjoy it." action={book && <Btn size="sm" variant="soft" icon="plus" onClick={() => setSp({ new: '1', d: sel }, { replace: true })}>Book</Btn>} />}
          {dayB.map((b) => (
            <div key={b.id} className="li" style={{ alignItems: 'flex-start' }}>
              <span className="av" style={{ '--c': 'var(--t-plum)', borderRadius: 14 }}><b style={{ fontSize: 12 }}>{b.slot}</b></span>
              <div className="t"><b>{b.name}</b><span>{b.type}</span>{b.notes && <span>“{b.notes}”</span>}
                <div className="hs wrapx" style={{ '--g': '6px', marginTop: 8 }}><Chip sm tone={ST[b.status]?.[1]}>{ST[b.status]?.[0]}</Chip>
                  {b.status === 'booked' && <Btn size="sm" variant="soft" onClick={() => setStatus(b, 'confirmed')}>Confirm</Btn>}
                  {['booked', 'confirmed'].includes(b.status) && <><Btn size="sm" variant="ghost" onClick={() => setMoving(b)}>Move</Btn><Btn size="sm" variant="ghost" onClick={() => setStatus(b, 'completed')}>Done</Btn><Btn size="sm" variant="ghost" onClick={() => setStatus(b, 'cancelled')}>Cancel</Btn></>}
                  {b.phone && <a className="bt ghost sm ic" href={waLink(b.phone, `Hello ${b.name?.split(' ')[0]}, confirming your ${b.type} on ${fmtDay(b.date)} at ${b.slot}.`)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon n="whatsapp" /></a>}</div></div>
            </div>
          ))}
          {dayO.map((o) => <div key={o.id} className="li click" onClick={() => nav(`/admin/orders?o=${o.id}`)}><span className="av" style={{ '--c': 'var(--t-amber)', borderRadius: 14 }}><Icon n="clock" size={17} /></span><div className="t"><b>{orderTitle(o)} due</b><span>{orderNo(o)} · {o.profiles?.full_name} · {o.stage}</span></div></div>)}
          {dayT.map((t) => <div key={t.id} className="li"><span className="av" style={{ '--c': 'var(--t-sky)', borderRadius: 14 }}><Icon n="scissors" size={17} /></span><div className="t"><b>{t.title || t.milestone}</b><span>{t.assignee || 'Unassigned'}{t.orders ? ` · ${orderNo(t.orders)}` : ''}</span></div></div>)}
        </Card>
      </div>
      <RescheduleSheet booking={moving} title="Move this appointment" onClose={() => setMoving(null)} onSave={async ({ date, slot }) => { await api(`/admin/bookings/${moving.id}`, { method: 'PATCH', body: { date, slot } }); toast('Appointment moved'); setSel(date); load() }} />
      {book && <NewAppointment open={sp.get('new') === '1'} date={sp.get('d') || sel} booked={data.bookings} onClose={() => setSp({}, { replace: true })} onSaved={(d) => { setSel(d); load() }} />}
    </Page>
  )
}

function NewAppointment({ open, onClose, date, booked, onSaved }) {
  const toast = useToast(), [f, setF] = useState({ user_id: '', name: '', phone: '', type: BOOKING_TYPES[0], date, slot: '', notes: '' }), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { if (open) { setF((x) => ({ ...x, date, slot: '' })); setErr('') } }, [open])
  const taken = (s) => booked.some((b) => b.date === f.date && b.slot === s && b.status !== 'cancelled')
  const save = async () => { setBusy(true); setErr(''); try { await api('/admin/bookings', { method: 'POST', body: { ...f, user_id: f.user_id || null } }); toast('Appointment booked'); onSaved(f.date); onClose(); setF({ ...f, name: '', phone: '', notes: '', user_id: '' }) } catch (e) { setErr(e.message) } setBusy(false) }
  return (
    <Sheet open={open} onClose={onClose} title="Book an appointment" foot={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!f.name.trim() || !f.slot} onClick={save}>Book</Btn></>}>
      <div className="vs" style={{ '--g': '14px' }}>
        <CustomerSelect label="Existing customer (optional)" allowNone value={f.user_id} onChange={(id, c) => setF({ ...f, user_id: id, name: c?.full_name || f.name, phone: c?.phone || f.phone })} />
        <div className="fgrid c2"><Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><Field label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <Select label="Type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{BOOKING_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
        <Field label="Date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, slot: '' })} />
        <div><div className="card-t" style={{ marginBottom: 8 }}>Time</div><div className="pickers">{SLOTS.map((s) => <button key={s} type="button" disabled={taken(s)} className={`pick ${f.slot === s ? 'on' : ''}`} style={taken(s) ? { opacity: 0.35, textDecoration: 'line-through' } : undefined} onClick={() => setF({ ...f, slot: s })}>{s}</button>)}</div></div>
        <Area label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        <Msg>{err}</Msg>
      </div>
    </Sheet>
  )
}
