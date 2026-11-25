import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Card, Chip, Empty, Loading, Page } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { downloadIcs, fmtDay, ymd } from '../../lib/format'

export default function Fittings() {
  const toast = useToast(), [list, setList] = useState(null)
  const load = () => api('/me/fittings').then(setList).catch(() => setList([]))
  useEffect(() => { load() }, [])
  const cancel = async (b) => { if (!confirm('Cancel this appointment?')) return; try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); toast('Appointment cancelled'); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  if (!list) return <Page><Loading /></Page>
  const today = ymd(new Date()), up = list.filter((b) => b.date >= today && b.status !== 'cancelled'), past = list.filter((b) => !up.includes(b))
  const Row = ({ b, live }) => <div className="li"><div className="av" style={{ '--c': live ? 'var(--t-plum)' : 'var(--fg3)', borderRadius: 14 }}><b style={{ fontSize: 12 }}>{b.slot}</b></div><div className="t"><b>{b.type}</b><span>{fmtDay(b.date)}</span></div><Chip sm tone={b.status === 'confirmed' ? 't-sage' : b.status === 'cancelled' ? 't-rose' : b.status === 'completed' ? 't-mute' : 't-amber'}>{b.status}</Chip>{live && <><Btn size="sm" variant="ghost" onClick={() => downloadIcs('appointment.ics', { title: `Ella’s Couture · ${b.type}`, date: b.date, time: b.slot })} icon="calendar" aria-label="Add to calendar" /><Btn size="sm" variant="ghost" onClick={() => cancel(b)}>Cancel</Btn></>}</div>
  return (
    <Page kicker="Consultations & fittings" title="Appointments" actions={<Btn as={Link} to="/booking" variant="gold" icon="plus">Book</Btn>}>
      <div className="g2" style={{ alignItems: 'start' }}>
        <Card title="Upcoming" big>{up.length ? up.map((b) => <Row key={b.id} b={b} live />) : <Empty icon="calendar" title="Nothing booked" text="Reserve your next consultation or fitting." action={<Btn as={Link} to="/booking" size="sm" variant="soft">Book now</Btn>} />}</Card>
        <Card title="Past" big>{past.length ? past.map((b) => <Row key={b.id} b={b} />) : <p className="mute">No past appointments.</p>}</Card>
      </div>
    </Page>
  )
}
