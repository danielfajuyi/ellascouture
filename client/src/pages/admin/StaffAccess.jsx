import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, Banner, Btn, Card, Chip, Field, Loading, Msg, Select } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago } from '../../lib/format'

const ROLES = {
  owner: ['Owner', 'Everything, including money, settings, staff and the activity log.', 'gold'],
  frontdesk: ['Front desk', 'Customers, orders, payments, invoices, appointments and follow-ups. Cannot see income or profit, change settings or delete things.', 'sky'],
  tailor: ['Tailor', 'Only orders assigned to them: design, measurements and stage. No prices, payments or customer contact details.', 'plum'],
}

export default function StaffAccess() {
  const { profile } = useAuth(), toast = useToast()
  const [list, setList] = useState(null), [err, setErr] = useState(''), [add, setAdd] = useState(false), [f, setF] = useState({ full_name: '', email: '', staff_role: 'frontdesk', password: '' }), [busy, setBusy] = useState(false), [reveal, setReveal] = useState(null), [edit, setEdit] = useState(null)
  const load = () => api('/admin/staff').then((d) => { setList(d.staff); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const act = async (fn, ok) => { setErr(''); setBusy(true); try { const r = await fn(); if (ok) toast(ok); await load(); return r } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  const create = async () => { const r = await act(() => api('/admin/staff', { method: 'POST', body: { ...f, password: f.password || undefined } })); if (r) { setAdd(false); setF({ full_name: '', email: '', staff_role: 'frontdesk', password: '' }); setReveal({ name: f.full_name, email: f.email, password: r.temp_password, role: f.staff_role }) } }
  if (!list) return err ? <Msg>{err}</Msg> : <Loading rows={2} h={80} />
  return (
    <div className="vs" style={{ '--g': '16px' }}>
      <Card title="What each role can do" big>
        <div className="vs" style={{ '--g': '10px' }}>{Object.entries(ROLES).map(([k, [l, d, t]]) => <div key={k} className="hs" style={{ alignItems: 'flex-start' }}><Chip tone={`t-${t}`}>{l}</Chip><span className="mute2 sp" style={{ fontSize: 14 }}>{d}</span></div>)}</div>
      </Card>
      <Card title="Team access" big action={<Btn variant="gold" size="sm" icon="plus" onClick={() => setAdd(true)}>Add team member</Btn>}>
        {err && <div style={{ marginBottom: 12 }}><Msg>{err}</Msg></div>}
        {list.map((p) => (
          <div key={p.id} className="li click" onClick={() => !p.env && p.id !== profile.id && setEdit(p)}>
            <Avatar name={p.full_name} />
            <div className="t"><b>{p.full_name || 'Unnamed'}{p.id === profile.id ? ' (you)' : ''}</b><span>{p.email || 'No email'} · {p.last_login_at ? `last seen ${ago(p.last_login_at)}` : p.env ? 'server administrator' : 'never signed in'}</span></div>
            <div className="hs wrapx" style={{ '--g': '6px', justifyContent: 'flex-end' }}>{p.mfa ? <Chip sm tone="t-sage" icon="lock">2-step</Chip> : <Chip sm tone="t-amber">No 2-step</Chip>}<Chip sm tone={`t-${ROLES[p.staff][2]}`}>{ROLES[p.staff][0]}</Chip></div>
          </div>
        ))}
      </Card>

      <Sheet open={add} onClose={() => setAdd(false)} title="Add team member" sub="They sign in at /admin/login"
        foot={<><Btn variant="ghost" onClick={() => setAdd(false)}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!f.full_name.trim() || !f.email.trim()} onClick={create}>Add to team</Btn></>}>
        <div className="vs" style={{ '--g': '14px' }}>
          <Field label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
          <Field label="Email address" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Select label="Role" value={f.staff_role} onChange={(e) => setF({ ...f, staff_role: e.target.value })}>{Object.entries(ROLES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select>
          <p className="mute" style={{ fontSize: 13.5, marginTop: -4 }}>{ROLES[f.staff_role][1]}</p>
          <Field label="Temporary password (optional)" type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} hint="Leave empty and we’ll make a strong one for you to hand over." />
          <Msg>{err}</Msg>
        </div>
      </Sheet>

      <Sheet open={!!reveal} onClose={() => setReveal(null)} title={`${reveal?.name || 'Team member'} is on the team`} sub="Share these sign-in details privately">
        {reveal && <div className="vs" style={{ '--g': '14px' }}>
          <div className="card flat" style={{ padding: 16 }}><div className="kv2"><span>Sign in at</span><span>{location.origin}/admin/login</span></div><div className="kv2"><span>Email</span><span>{reveal.email}</span></div>{reveal.password && <div className="kv2"><span>Temporary password</span><b style={{ letterSpacing: '.06em' }}>{reveal.password}</b></div>}</div>
          <Banner tone="amber" icon="alert" title="Shown once.">{reveal.password ? 'Copy the password now. Ask them to change it and to turn on two-step verification (Settings, Security).' : 'They can sign in with the password you chose.'}</Banner>
          <Btn variant="gold" icon="copy" onClick={() => { navigator.clipboard?.writeText(`Sign in: ${location.origin}/admin/login\nEmail: ${reveal.email}${reveal.password ? `\nPassword: ${reveal.password}` : ''}`); toast('Copied') }}>Copy details</Btn>
        </div>}
      </Sheet>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.full_name || 'Team member'} sub={edit?.email}>
        {edit && <div className="vs" style={{ '--g': '14px' }}>
          <Select label="Role" value={edit.staff} onChange={(e) => act(async () => { await api(`/admin/staff/${edit.id}`, { method: 'PATCH', body: { staff_role: e.target.value } }); setEdit({ ...edit, staff: e.target.value }) }, 'Role updated')}>{Object.entries(ROLES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select>
          <p className="mute" style={{ fontSize: 13.5, marginTop: -4 }}>{ROLES[edit.staff][1]}</p>
          <Msg>{err}</Msg>
          <div className="stitch" style={{ margin: 0 }} />
          <div className="hs wrapx">
            <Btn size="sm" icon="lock" disabled={!edit.mfa} onClick={() => act(() => api(`/admin/staff/${edit.id}/mfa-reset`, { method: 'POST' }), 'Two-step verification reset').then(() => setEdit({ ...edit, mfa: false }))}>Reset 2-step</Btn>
            <Btn size="sm" icon="edit" onClick={async () => { const r = await act(() => api(`/admin/staff/${edit.id}/password`, { method: 'POST' })); if (r) { setReveal({ name: edit.full_name, email: edit.email, password: r.temp_password }); setEdit(null) } }}>New temporary password</Btn>
            <Btn size="sm" variant="dng" icon="trash" onClick={() => { if (confirm(`Remove ${edit.full_name}’s studio access? Their account and history are kept.`)) act(() => api(`/admin/staff/${edit.id}`, { method: 'DELETE' }), 'Access removed').then(() => setEdit(null)) }}>Remove access</Btn>
          </div>
        </div>}
      </Sheet>
    </div>
  )
}
