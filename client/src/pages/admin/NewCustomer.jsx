import { useState } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Btn, Field, Msg, Pickers, Select } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { TAGS } from '../../lib/constants'

const blank = { full_name: '', phone: '', email: '', gender: 'female', birthday: '', address: '', tags: [], notes: '' }
export default function NewCustomer({ open, onClose, onCreated }) {
  const toast = useToast(), [f, setF] = useState(blank), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => {
    setBusy(true); setErr('')
    try { const c = await api('/admin/clients', { method: 'POST', body: { ...f, birthday: f.birthday || null } }); toast(`${c.full_name} added`); setF(blank); onCreated?.(c); onClose() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <Sheet open={open} onClose={onClose} title="New customer" sub="Save their details once, reuse them on every order"
      foot={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!f.full_name.trim()} onClick={save}>Save customer</Btn></>}>
      <div className="vs" style={{ '--g': '14px' }}>
        <Field label="Full name" value={f.full_name} onChange={set('full_name')} autoFocus />
        <div className="fgrid c2"><Field label="Phone / WhatsApp" inputMode="tel" value={f.phone} onChange={set('phone')} /><Field label="Email (optional)" type="email" value={f.email} onChange={set('email')} hint="Add it so they can sign in later with “Forgot password”." /></div>
        <div className="fgrid c2"><Select label="Gender" value={f.gender} onChange={set('gender')}><option value="female">Female</option><option value="male">Male</option><option value="">Prefer not to say</option></Select><Field label="Birthday" type="date" value={f.birthday} onChange={set('birthday')} /></div>
        <Field label="Address (optional)" value={f.address} onChange={set('address')} />
        <div><div className="card-t" style={{ marginBottom: 8 }}>Tags</div><Pickers multi items={TAGS} value={f.tags} onChange={(tags) => setF({ ...f, tags })} /></div>
        <Area label="Notes" value={f.notes} onChange={set('notes')} />
        <Msg>{err}</Msg>
      </div>
    </Sheet>
  )
}
