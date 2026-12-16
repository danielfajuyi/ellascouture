import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import BodyMap from '../../components/ui/BodyMap'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Avatar, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, Pickers, Select, Seg, Stat, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api, uploadMedia } from '../../lib/api'
import { TAGS, fieldLabel } from '../../lib/constants'
import { ago, fmtDate, naira, waLink } from '../../lib/format'
import { diff, filled, showVal } from '../../lib/measure'
import { orderNo } from '../../lib/orders'
import { useMeasureFields, useUnit } from '../../lib/useMeasure'
import { OrderCard } from './parts'
import MeasureSheet from './MeasureSheet'
import MeasureRequests from './MeasureRequests'
import NewOrder from './NewOrder'
import OrderDrawer from './OrderDrawer'
import { useTeam } from './parts'

export default function CustomerProfile() {
  const { id } = useParams(), nav = useNavigate(), toast = useToast(), team = useTeam(), { can } = useAuth()
  const [history, setHistory] = useState([])
  useEffect(() => { if (can('followups')) api(`/admin/followups/history?client_id=${id}`).then(setHistory).catch(() => {}) }, [id])
  const [c, setC] = useState(null), [err, setErr] = useState(''), [tab, setTab] = useState('overview')
  const [unit, setUnit] = useUnit(), fields = useMeasureFields()
  const [sel, setSel] = useState(null), [active, setActive] = useState(null)
  const [mSheet, setMSheet] = useState(null), [edit, setEdit] = useState(false), [newOrder, setNewOrder] = useState(false), [openOrder, setOpenOrder] = useState(null), [mats, setMats] = useState([])
  const load = () => api(`/admin/clients/${id}`).then((d) => { setC(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load(); api('/admin/materials').then(setMats).catch(() => {}) }, [id])

  const sets = c?.measurements || []
  const cur = sets.find((s) => s.id === sel) || sets[0]
  const prevOf = (s) => sets[sets.findIndex((x) => x.id === s.id) + 1]
  const orders = useMemo(() => (c?.orders || []).map((o) => ({ ...o, profiles: { full_name: c.full_name, phone: c.phone } })), [c])
  const stats = useMemo(() => { const live = orders.filter((o) => o.status !== 'cancelled'); return { n: live.length, spent: live.reduce((s, o) => s + Number(o.paid_ngn || 0), 0), bal: live.reduce((s, o) => s + Math.max(0, Number(o.total_ngn || 0) - Number(o.paid_ngn || 0)), 0) } }, [orders])
  const o = orders.find((x) => x.id === openOrder)

  if (err) return <Page back={<Link className="back" to="/admin/customers"><Icon n="arrow-l" size={16} />Customers</Link>}><Msg>{err}</Msg></Page>
  if (!c) return <Page><Loading rows={3} h={140} /></Page>

  const saveSet = async ({ values, note }, existing) => {
    if (existing) await api(`/admin/measurements/${existing.id}`, { method: 'PATCH', body: { values, note } })
    else await api(`/admin/clients/${id}/measurements`, { method: 'POST', body: { name: `Fit · ${new Date().toLocaleDateString()}`, values, note } })
    toast('Measurements saved'); setSel(null); await load()
  }
  const addPhoto = async (e) => { try { for (const f of e.target.files) { const m = await uploadMedia(f); cur.photos = [...(cur.photos || []), m.url]; await api(`/admin/measurements/${cur.id}`, { method: 'PATCH', body: { photos: cur.photos } }) } toast('Inspiration saved'); load() } catch (er) { toast(er.message, { tone: 'rose' }) } }
  const shareText = (s) => `Measurements for ${c.full_name} (${fmtDate(s.created_at.slice(0, 10))}, ${unit}):\n` + filled(s.values).map(([k, v]) => `${k}: ${showVal(v, unit)} ${unit}`).join('\n')
  const delSet = async (s) => { if (!confirm('Delete this measurement set?')) return; await api(`/admin/measurements/${s.id}`, { method: 'DELETE' }); toast('Deleted'); setSel(null); load() }
  const media = c.media || []

  return (
    <Page back={<Link className="back" to="/admin/customers"><Icon n="arrow-l" size={16} />Customers</Link>}>
      <section className="card pad" style={{ marginBottom: 18, overflow: 'hidden' }}>
        <div className="ruler" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 14, opacity: 0.35, color: 'var(--gold)' }} />
        <div className="hs wrapx" style={{ '--g': '20px', alignItems: 'flex-start', marginTop: 8 }}>
          <Avatar name={c.full_name} size="xl" ring />
          <div className="sp" style={{ minWidth: 220 }}>
            <h1 className="pg-title" style={{ margin: 0, fontSize: 'clamp(28px,3.4vw,40px)' }}>{c.full_name || 'Unnamed customer'}</h1>
            <div className="hs wrapx" style={{ '--g': '6px', marginTop: 10 }}>{c.tags?.map((t) => <Chip key={t} tone="t-plum">{t}</Chip>)}{c.walk_in && <Chip tone="t-mute">Walk-in</Chip>}{c.gender && <Chip tone="t-mute">{c.gender}</Chip>}</div>
            <div className="mute" style={{ marginTop: 10, display: 'grid', gap: 2, fontSize: 14 }}>{c.phone && <span>{c.phone}</span>}{c.email && <span>{c.email}</span>}{c.birthday && <span>🎂 {fmtDate(c.birthday, { day: 'numeric', month: 'long' })}</span>}{c.address && <span>{c.address}</span>}</div>
          </div>
          <div className="hs wrapx" style={{ '--g': '8px' }}>
            {c.phone && <a className="bt sm" href={`tel:${c.phone}`}><Icon n="phone" />Call</a>}
            {c.phone && <a className="bt sm" href={waLink(c.phone, `Hello ${c.full_name?.split(' ')[0]}, `)} target="_blank" rel="noreferrer"><Icon n="whatsapp" />WhatsApp</a>}
            <Btn size="sm" icon="edit" onClick={() => setEdit(true)}>Edit</Btn>
            {can('backup') && <Btn size="sm" variant="ghost" icon="download" onClick={async () => { try { const d = await api(`/admin/clients/${id}/export`); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = `${(c.full_name || 'customer').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-data.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Their data was downloaded') } catch (e) { toast(e.message, { tone: 'rose' }) } }}>Export data</Btn>}
            <Btn size="sm" variant="gold" icon="plus" onClick={() => setNewOrder(true)}>New order</Btn>
          </div>
        </div>
      </section>
      <div className="g4" style={{ marginBottom: 22 }}>
        <Stat icon="orders" tone="sky" label="Orders" value={stats.n} />
        <Stat icon="wallet" tone="sage" label="Paid to date" value={stats.spent} money />
        <Stat icon="alert" tone={stats.bal ? 'rose' : 'sage'} label="Balance owed" value={stats.bal} money />
        <Stat icon="calendar" tone="plum" label="Customer since" value={fmtDate(c.created_at?.slice(0, 10), { month: 'short', year: 'numeric' })} foot={`${c.fittings?.length || 0} appointment${c.fittings?.length === 1 ? '' : 's'}`} />
      </div>

      <TabBar id="cp" value={tab} onChange={setTab} items={[['overview', 'Overview'], ['measure', 'Measurements', sets.length || ''], ['orders', 'Orders', orders.length || ''], ['media', 'Media', media.length || ''], ['notes', 'Notes']]} />

      {tab === 'overview' && (
        <div className="g-main">
          <Card title="Recent orders" big>{orders.length === 0 ? <Empty icon="orders" title="No orders yet" action={<Btn variant="gold" icon="plus" onClick={() => setNewOrder(true)}>Create order</Btn>} /> : <div className="vs">{orders.slice(0, 3).map((x) => <OrderCard key={x.id} o={x} onOpen={() => setOpenOrder(x.id)} />)}</div>}</Card>
          <div className="vs" style={{ '--g': '16px' }}>
            <Card title="Latest fit" big action={<button className="link" onClick={() => setTab('measure')}>Open</button>}>{cur ? <><div className="mchips">{filled(cur.values).slice(0, 8).map(([k, v]) => <span className="mchip" key={k}><span>{k}</span><b>{showVal(v, unit)}</b></span>)}</div><p className="mute" style={{ fontSize: 12.5, marginTop: 10 }}>Taken {ago(cur.created_at)}{cur.taken_by ? ` by ${cur.taken_by}` : ''}</p></> : <p className="mute">No measurements yet.</p>}</Card>
            {can('followups') && <Card title="Messages sent" big>{history.length === 0 ? <p className="mute">No follow-ups sent yet.</p> : history.slice(0, 5).map((h) => <div key={h.id} className="kv2"><span style={{ textTransform: 'capitalize' }}>{h.kind.replace('_', ' ')} · {h.channel}</span><span>{ago(h.created_at)}{h.sent_by_name ? ` · ${h.sent_by_name}` : ''}</span></div>)}</Card>}
            <Card title="Appointments" big>{c.fittings?.length ? c.fittings.slice(0, 4).map((b) => <div key={b.id} className="kv2"><span>{b.type}</span><span>{fmtDate(b.date, { day: 'numeric', month: 'short' })} · {b.slot}</span></div>) : <p className="mute">None booked.</p>}</Card>
          </div>
        </div>
      )}

      {tab === 'measure' && (
        <div className="vs" style={{ '--g': '18px' }}>
          {can('customers') && <MeasureRequests client={c} onDone={load} />}
          <div className="hs wrapx"><Seg id="cpu" value={unit} onChange={setUnit} items={[['in', 'Inches'], ['cm', 'cm']]} /><span className="sp" /><Btn variant="gold" icon="ruler" onClick={() => setMSheet({ initial: cur })}>Take new measurements</Btn></div>
          {sets.length === 0 ? <Empty icon="ruler" title="No measurements yet" text="Record a full set once, then update it at every fitting. Every version is kept." action={<Btn variant="gold" icon="ruler" onClick={() => setMSheet({})}>Take measurements</Btn>} /> : (
            <div className="g2" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', alignItems: 'start' }}>
              <Card title={`Body map · ${fmtDate(cur.created_at.slice(0, 10))}`}><BodyMap values={cur.values} unit={unit} active={active} onSelect={(k) => setActive(k === active ? null : k)} fields={fields} />
                {active && <p className="tc" style={{ marginTop: 10 }}><b>{fieldLabel(fields.find((f) => f.key === active) || { key: active })}</b>: {showVal(cur.values[active], unit) || 'not recorded'} {unit}</p>}</Card>
              <div className="vs" style={{ '--g': '14px' }}>
                <div className="card-t">Fit history</div>
                {sets.map((s, i) => {
                  const d = diff(s.values, prevOf(s)?.values)
                  return (
                    <div key={s.id} className={`mset ${s.id === cur.id ? 'cur' : ''}`}>
                      <div className="hs"><b className="sp">{fmtDate(s.created_at.slice(0, 10))} <span className="mute" style={{ fontWeight: 500 }}>· {new Date(s.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></b>{i === 0 && <Chip sm tone="t-sage">Current</Chip>}{s.source === 'client' && !s.verified && <Chip sm tone="t-amber" icon="alert">Self-measured · check at fitting</Chip>}</div>
                      <div className="mchips">{filled(s.values).map(([k, v]) => <span key={k} className={`mchip ${d[k] > 0 ? 'up' : d[k] < 0 ? 'dn' : ''}`}><span>{k}</span><b>{showVal(v, unit)} {unit}</b>{d[k] ? <em style={{ '--c': d[k] > 0 ? 'var(--t-sage)' : 'var(--t-amber)' }}>{d[k] > 0 ? '+' : ''}{Math.round(d[k] / (unit === 'in' ? 2.54 : 1) * 10) / 10}</em> : null}</span>)}</div>
                      {s.note && <p className="mute" style={{ fontSize: 13 }}>“{s.note}”</p>}
                      <div className="hs wrapx" style={{ '--g': '6px' }}>
                        {s.source === 'client' && !s.verified && <Btn size="sm" variant="gold" icon="check" onClick={async () => { await api(`/admin/measurements/${s.id}`, { method: 'PATCH', body: { verified: true } }); toast('Marked as checked'); load() }}>Mark as checked</Btn>}
                        {s.id !== cur.id && <Btn size="sm" variant="soft" onClick={() => setSel(s.id)}>View on map</Btn>}
                        <Btn size="sm" variant="ghost" icon="edit" onClick={() => setMSheet({ initial: s, existing: s })}>Edit</Btn>
                        <Btn size="sm" variant="ghost" icon="copy" onClick={() => { navigator.clipboard?.writeText(shareText(s)); toast('Copied') }}>Copy</Btn>
                        {c.phone && <a className="bt ghost sm" href={waLink(c.phone, shareText(s))} target="_blank" rel="noreferrer"><Icon n="share" />Share</a>}
                        <Btn size="sm" variant="ghost" icon="trash" onClick={() => delSet(s)} aria-label="Delete" />
                      </div>
                    </div>
                  )
                })}
                <div className="card-t" style={{ marginTop: 6 }}>Inspiration · saved with this profile</div>
                <div className="mood">{(cur.photos || []).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" /></a>)}<label className="drop2" style={{ aspectRatio: '3/4', padding: 8 }}><Icon n="plus" /><span>Add</span><input hidden type="file" accept="image/*" multiple onChange={addPhoto} /></label></div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (orders.length === 0 ? <Empty icon="orders" title="No orders yet" action={<Btn variant="gold" icon="plus" onClick={() => setNewOrder(true)}>Create order</Btn>} /> : <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>{orders.map((x) => <OrderCard key={x.id} o={x} onOpen={() => setOpenOrder(x.id)} />)}</div>)}

      {tab === 'media' && (media.length === 0 ? <Empty icon="image" title="No fitting media yet" text="Photos and videos you upload on an order appear here and in the customer’s vault." /> : <div className="media-grid">{media.map((m) => <div key={m.id}>{m.kind === 'video' ? <video src={m.url} controls preload="metadata" /> : <img src={m.url} alt="" />}</div>)}</div>)}

      {tab === 'notes' && <Card title="Private notes" big><p style={{ whiteSpace: 'pre-wrap', color: c.notes ? undefined : 'var(--fg3)' }}>{c.notes || 'No notes yet. Use Edit to add preferences, allergies, event dates…'}</p></Card>}

      <MeasureSheet open={!!mSheet} onClose={() => setMSheet(null)} unit={unit} initial={mSheet?.initial} title={mSheet?.existing ? 'Edit measurements' : 'Take measurements'} onSave={(d) => saveSet(d, mSheet?.existing)} />
      <EditCustomer open={edit} onClose={() => setEdit(false)} c={c} onSaved={load} onDeleted={() => nav('/admin/customers')} />
      <NewOrder open={newOrder} clientId={id} onClose={() => setNewOrder(false)} onCreated={(x) => { load(); setOpenOrder(x.id); setTab('orders') }} />
      {o && <OrderDrawer order={o} mats={mats} team={team} reload={load} onClose={() => setOpenOrder(null)} onDeleted={() => { setOpenOrder(null); load() }} />}
    </Page>
  )
}

function EditCustomer({ open, onClose, c, onSaved, onDeleted }) {
  const toast = useToast(), { can } = useAuth(), [f, setF] = useState({}), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { if (open) setF({ full_name: c.full_name || '', phone: c.phone || '', gender: c.gender || '', birthday: c.birthday || '', address: c.address || '', tags: c.tags || [], notes: c.notes || '' }) }, [open])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => { setBusy(true); setErr(''); try { await api(`/admin/clients/${c.id}`, { method: 'PATCH', body: f }); toast('Saved'); onSaved(); onClose() } catch (e) { setErr(e.message) } setBusy(false) }
  const del = async () => { if (!confirm(`Delete ${c.full_name}? Their orders and measurements are removed too.`)) return; try { await api(`/admin/clients/${c.id}`, { method: 'DELETE' }); toast('Customer deleted'); onDeleted() } catch (e) { setErr(e.message) } }
  return (
    <Sheet open={open} onClose={onClose} title="Edit customer" foot={<>{can('customers.delete') && <Btn variant="dng" onClick={del} style={{ marginRight: 'auto' }}>Delete</Btn>}<Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} onClick={save}>Save</Btn></>}>
      <div className="vs" style={{ '--g': '14px' }}>
        <Field label="Full name" value={f.full_name || ''} onChange={set('full_name')} />
        <div className="fgrid c2"><Field label="Phone" value={f.phone || ''} onChange={set('phone')} /><Field label="Birthday" type="date" value={f.birthday || ''} onChange={set('birthday')} /></div>
        <div className="fgrid c2"><Select label="Gender" value={f.gender || ''} onChange={set('gender')}><option value="">Not set</option><option value="female">Female</option><option value="male">Male</option></Select><Field label="Address" value={f.address || ''} onChange={set('address')} /></div>
        <div><div className="card-t" style={{ marginBottom: 8 }}>Tags</div><Pickers multi items={TAGS} value={f.tags} onChange={(tags) => setF({ ...f, tags })} /></div>
        <Area label="Private notes" value={f.notes || ''} onChange={set('notes')} />
        <Msg>{err}</Msg>
      </div>
    </Sheet>
  )
}
