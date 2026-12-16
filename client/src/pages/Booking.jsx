import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Split from '../components/Split'
import { api } from '../lib/api'
import { BOOKING_TYPES } from '../lib/constants'
import { getSource } from '../lib/attribution'

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function Calendar({ value, onPick }) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const [view, setView] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const lead = (view.getDay() + 6) % 7
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const canPrev = view > new Date(today.getFullYear(), today.getMonth(), 1)
  const go = (n) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1))
  return (
    <div style={{ maxWidth: 520 }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 20 }}>
        <span className="h3">{view.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</span>
        <span className="row" style={{ gap: 8 }}>
          <button className="pill" disabled={!canPrev} onClick={() => go(-1)} aria-label="Previous month">‹</button>
          <button className="pill" onClick={() => go(1)} aria-label="Next month">›</button>
        </span>
      </div>
      <div className="cal">
        {DOW.map((d, i) => <span className="dow" key={i}>{d}</span>)}
        {Array.from({ length: lead }).map((_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(view.getFullYear(), view.getMonth(), i + 1)
          return <button key={i} className={`day ${iso(d) === value ? 'on' : ''}`} disabled={d < today} onClick={() => onPick(iso(d))}>{i + 1}</button>
        })}
      </div>
    </div>
  )
}

export default function Booking() {
  const [type, setType] = useState(BOOKING_TYPES[1])
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState([])
  const [slot, setSlot] = useState('')
  const [f, setF] = useState({ name: '', phone: '', email: '', notes: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (!date) return
    setSlot(''); api(`/bookings/slots?date=${date}`).then(setSlots).catch((e) => setErr(e.message))
  }, [date])

  async function book() {
    setBusy(true); setErr('')
    try { await api('/bookings', { method: 'POST', body: { type, date, slot, ...f, source: getSource() } }); setDone(true) }
    catch (e) { setErr(e.message) }
    setBusy(false)
  }

  return (
    <section className="sec top">
      <div className="wrap">
        <p className="kicker">Visit the studio</p>
        <Split as="h1" className="display" text="Book a *consultation*" />
        <AnimatePresence mode="wait">
          {done ? (
            <motion.div key="ok" className="panel" style={{ marginTop: 80, maxWidth: 640 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <p className="h3">You’re booked</p>
              <p className="muted" style={{ marginTop: 12 }}>{type} on {date} at {slot}. We’ll confirm with you shortly.</p>
            </motion.div>
          ) : (
            <motion.div key="f" className="split" style={{ marginTop: 80 }}>
              <div style={{ display: 'grid', gap: 56 }}>
                <div><p className="kicker" style={{ marginBottom: 14 }}>1 · What would you like?</p>
                  <div className="row" style={{ gap: 10 }}>{BOOKING_TYPES.map((t) => <button key={t} className={`pill ${t === type ? 'on' : ''}`} onClick={() => setType(t)}>{t}</button>)}</div></div>
                <div><p className="kicker" style={{ marginBottom: 20 }}>2 · Pick a date</p><Calendar value={date} onPick={setDate} /></div>
                {date && (
                  <div><p className="kicker" style={{ marginBottom: 14 }}>Available times</p>
                    <div className="row" style={{ gap: 10 }}>
                      {slots.length ? slots.map((s) => <button key={s} className={`pill ${s === slot ? 'on' : ''}`} onClick={() => setSlot(s)}>{s}</button>) : <span className="muted">No times left on this day.</span>}
                    </div></div>
                )}
              </div>
              <div style={{ display: 'grid', gap: 32 }}>
                <p className="kicker">3 · Your details</p>
                <label className="field"><span>Name</span><input value={f.name} onChange={set('name')} /></label>
                <label className="field"><span>Phone / WhatsApp</span><input value={f.phone} onChange={set('phone')} /></label>
                <label className="field"><span>Email</span><input type="email" value={f.email} onChange={set('email')} /></label>
                <label className="field"><span>Notes</span><textarea value={f.notes} onChange={set('notes')} /></label>
                {err && <p className="err">{err}</p>}
                <div><button className="btn solid" disabled={busy || !date || !slot || !f.name} onClick={book}>{busy ? 'Booking…' : 'Confirm booking'}</button></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
