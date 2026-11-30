import { useEffect, useState } from 'react'
import { Sheet } from './ui/Sheet'
import { Btn, Field, Msg } from './ui/kit'
import { api } from '../lib/api'
import { fmtDay, ymd } from '../lib/format'

// Pick a new day and a free time slot. Used by customers (self-service) and by staff.
export default function RescheduleSheet({ booking, onClose, onSave, title = 'Move your appointment' }) {
  const [date, setDate] = useState(''), [slots, setSlots] = useState(null), [slot, setSlot] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const min = ymd(new Date())
  useEffect(() => { setDate(''); setSlot(''); setSlots(null); setErr('') }, [booking?.id])
  useEffect(() => { if (!date) return setSlots(null); setSlot(''); setSlots(null); api(`/bookings/slots?date=${date}`).then(setSlots).catch(() => setSlots([])) }, [date])
  const save = async () => { setBusy(true); setErr(''); try { await onSave({ date, slot }); onClose() } catch (e) { setErr(e.message) } setBusy(false) }
  return (
    <Sheet open={!!booking} onClose={onClose} title={title} sub={booking ? `Currently ${fmtDay(booking.date)} at ${booking.slot}` : ''}
      foot={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!date || !slot} onClick={save}>Confirm new time</Btn></>}>
      <div className="vs" style={{ '--g': '16px' }}>
        <Field label="New date" type="date" min={min} value={date} onChange={(e) => setDate(e.target.value)} />
        {date && <div><div className="card-t" style={{ marginBottom: 8 }}>Available times</div>
          {!slots ? <p className="mute">Checking…</p> : slots.length === 0 ? <p className="mute">No free times that day. Try another date.</p> : <div className="pickers">{slots.map((s) => <button key={s} type="button" className={`pick ${slot === s ? 'on' : ''}`} onClick={() => setSlot(s)}>{s}</button>)}</div>}</div>}
        <Msg>{err}</Msg>
      </div>
    </Sheet>
  )
}
