import { useEffect, useState, useMemo } from 'react'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'
import { Page, Badge, Modal, Fld } from '../../components/admin/Ui'
import { MEASURE_FIELDS, STAGES } from '../../lib/constants'

/* ── helpers ── */
const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

function MeasureDisplay({ values = {} }) {
  const entries = Object.entries(values).filter(([, v]) => v)
  if (!entries.length) return <p className="muted" style={{ fontSize: 14 }}>No measurements recorded.</p>
  return (
    <div className="measure-grid">
      {entries.map(([k, v]) => (
        <div className="measure-cell" key={k}>
          <b>{v}</b>
          <span>{k}</span>
        </div>
      ))}
    </div>
  )
}

function MeasureEdit({ values, onChange }) {
  return (
    <div className="row" style={{ gap: 20, flexWrap: 'wrap' }}>
      {MEASURE_FIELDS.map((k) => (
        <Fld key={k} label={`${k} (cm)`} grow="0 1 150px">
          <input
            inputMode="decimal"
            value={values[k] || ''}
            onChange={(e) => onChange({ ...values, [k]: e.target.value })}
            placeholder="—"
          />
        </Fld>
      ))}
    </div>
  )
}

/* ── client detail drawer ── */
function ClientDetail({ client, onClose, onUpdated }) {
  const [tab, setTab] = useState('profile')
  const [orders, setOrders] = useState(null)
  const [measurements, setMeasurements] = useState([])
  const [fittings, setFittings] = useState([])
  const [media, setMedia] = useState([])
  const [editProfile, setEditProfile] = useState(false)
  const [editMeasure, setEditMeasure] = useState(null) // { id, name, values } or 'new'
  const [profile, setProfile] = useState({ full_name: client.full_name || '', phone: client.phone || '', notes: client.notes || '' })
  const [newMeasure, setNewMeasure] = useState({ name: 'My measurements', values: {} })
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const run = async (fn, ok = '') => {
    setErr(''); setMsg(''); setBusy(true)
    try { await fn(); if (ok) setMsg(ok) } catch (e) { setErr(e.message) }
    setBusy(false)
  }

  const load = () => {
    api(`/admin/clients/${client.id}`).then((d) => {
      setOrders(d.orders || [])
      setMeasurements(d.measurements || [])
      setFittings(d.fittings || [])
      setMedia(d.media || [])
    }).catch(() => {})
  }

  useEffect(() => { load() }, [client.id])

  const saveProfile = () => run(async () => {
    await api(`/admin/clients/${client.id}`, { method: 'PATCH', body: profile })
    onUpdated({ ...client, ...profile })
    setEditProfile(false)
  }, 'Profile updated.')

  const saveMeasurement = (item) => run(async () => {
    if (item.id) {
      await api(`/admin/measurements/${item.id}`, { method: 'PATCH', body: { name: item.name, values: item.values } })
    } else {
      await api(`/admin/clients/${client.id}/measurements`, { method: 'POST', body: { name: item.name, values: item.values } })
    }
    setEditMeasure(null); load()
  }, 'Measurements saved.')

  const deleteMeasurement = (id) => run(async () => {
    await api(`/admin/measurements/${id}`, { method: 'DELETE' })
    load()
  }, 'Deleted.')

  const deleteClient = () => run(async () => {
    await api(`/admin/clients/${client.id}`, { method: 'DELETE' })
    onClose(); onUpdated(null)
  })

  const TABS = [
    { key: 'profile', label: 'Profile' },
    { key: 'measurements', label: 'Measurements' },
    { key: 'orders', label: `Orders${orders ? ` (${orders.length})` : ''}` },
    { key: 'fittings', label: 'Fittings' },
    { key: 'media', label: 'Media' },
  ]

  return (
    <div style={{ display: 'grid', gap: 0 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <div className="client-avatar" style={{ width: 56, height: 56, fontSize: 22 }}>
          {initials(client.full_name)}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ font: '400 24px var(--serif)', margin: 0 }}>{client.full_name || 'Unnamed'}</h2>
          <p style={{ fontSize: 13, opacity: .6, margin: '4px 0 0' }}>
            {client.email} {client.phone && `· ${client.phone}`}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: 28, borderBottom: '1px solid var(--line)', paddingBottom: 0 }}>
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}{tab === t.key && <i className="tab-ul" />}
          </button>
        ))}
      </div>

      {err && <p className="err" style={{ marginBottom: 16 }}>{err}</p>}
      {msg && <p className="ok" style={{ marginBottom: 16 }}>{msg}</p>}

      {/* Profile tab */}
      {tab === 'profile' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {editProfile ? (
            <>
              <div className="row" style={{ gap: 20 }}>
                <Fld label="Full name"><input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} /></Fld>
                <Fld label="Phone"><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="+234..." /></Fld>
              </div>
              <Fld label="Notes"><textarea value={profile.notes} onChange={(e) => setProfile({ ...profile, notes: e.target.value })} placeholder="Internal notes about this client…" /></Fld>
              <div style={{ display: 'flex', gap: 12 }}>
                <button className="btn solid" disabled={busy} onClick={saveProfile}>Save changes</button>
                <button className="btn" onClick={() => setEditProfile(false)}>Cancel</button>
              </div>
            </>
          ) : (
            <>
              <div className="kv"><span>Full name</span><span>{client.full_name || '—'}</span></div>
              <div className="kv"><span>Email</span><span>{client.email || '—'}</span></div>
              <div className="kv"><span>Phone</span><span>{client.phone || '—'}</span></div>
              <div className="kv"><span>Role</span><span style={{ textTransform: 'capitalize' }}>{client.role || 'client'}</span></div>
              {client.notes && (
                <div className="panel" style={{ marginTop: 8 }}>
                  <p className="client-section-title">Notes</p>
                  <p style={{ fontSize: 14, lineHeight: 1.7, opacity: .8 }}>{client.notes}</p>
                </div>
              )}
              <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                <button className="btn solid" onClick={() => setEditProfile(true)}>Edit profile</button>
                {client.phone && <a className="btn" href={`tel:${client.phone}`}>Call</a>}
                {client.phone && <a className="btn" href={`https://wa.me/${client.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
              </div>
            </>
          )}

          {/* Danger zone */}
          <div className="panel" style={{ borderColor: 'rgba(224,138,122,.3)', marginTop: 16 }}>
            <p className="client-section-title" style={{ color: '#e08a7a' }}>Danger zone</p>
            {confirmDelete ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <p style={{ fontSize: 14, opacity: .8 }}>This will permanently delete the client profile. Orders and payments are retained. This cannot be undone.</p>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button className="btn" style={{ borderColor: '#e08a7a', color: '#e08a7a' }} disabled={busy} onClick={deleteClient}>
                    {busy ? 'Deleting…' : 'Yes, delete client'}
                  </button>
                  <button className="btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <button className="pill danger" onClick={() => setConfirmDelete(true)}>Remove client</button>
            )}
          </div>
        </div>
      )}

      {/* Measurements tab */}
      {tab === 'measurements' && (
        <div style={{ display: 'grid', gap: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <p className="kicker">Measurement profiles</p>
            <button className="btn solid" onClick={() => { setNewMeasure({ name: 'New profile', values: {} }); setEditMeasure('new') }}>
              + Add profile
            </button>
          </div>

          {measurements.length === 0 && !editMeasure && (
            <p className="muted">No measurements saved for this client yet.</p>
          )}

          {measurements.map((m) => (
            <div className="panel" key={m.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <div>
                  <p style={{ fontWeight: 500, marginBottom: 4 }}>{m.name}</p>
                  <p style={{ fontSize: 12, opacity: .5 }}>{new Date(m.created_at).toLocaleDateString()}</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="pill" onClick={() => setEditMeasure({ ...m })}>Edit</button>
                  <button className="pill danger" onClick={() => deleteMeasurement(m.id)}>Delete</button>
                </div>
              </div>
              {editMeasure?.id === m.id ? (
                <div style={{ display: 'grid', gap: 16 }}>
                  <label className="field" style={{ flex: '1 1 100%' }}>
                    <span>Profile name</span>
                    <input value={editMeasure.name} onChange={(e) => setEditMeasure({ ...editMeasure, name: e.target.value })} />
                  </label>
                  <MeasureEdit values={editMeasure.values} onChange={(vals) => setEditMeasure({ ...editMeasure, values: vals })} />
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button className="btn solid" disabled={busy} onClick={() => saveMeasurement(editMeasure)}>Save</button>
                    <button className="btn" onClick={() => setEditMeasure(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <MeasureDisplay values={m.values} />
              )}
            </div>
          ))}

          {editMeasure === 'new' && (
            <div className="panel">
              <p className="client-section-title">New measurement profile</p>
              <div style={{ display: 'grid', gap: 16 }}>
                <label className="field" style={{ flex: '1 1 100%' }}>
                  <span>Profile name</span>
                  <input value={newMeasure.name} onChange={(e) => setNewMeasure({ ...newMeasure, name: e.target.value })} />
                </label>
                <MeasureEdit values={newMeasure.values} onChange={(vals) => setNewMeasure({ ...newMeasure, values: vals })} />
                <div style={{ display: 'flex', gap: 12 }}>
                  <button className="btn solid" disabled={busy} onClick={() => saveMeasurement(newMeasure)}>Save profile</button>
                  <button className="btn" onClick={() => setEditMeasure(null)}>Cancel</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Orders tab */}
      {tab === 'orders' && (
        <div>
          {orders === null && <p className="muted">Loading…</p>}
          {orders?.length === 0 && <p className="muted">No orders for this client yet.</p>}
          {orders?.length > 0 && (
            <div className="scroll-x">
              <table className="tbl">
                <thead><tr><th>Order</th><th>Type</th><th>Piece</th><th>Total</th><th>Paid</th><th>Stage</th><th>Status</th><th>Due</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{o.id.slice(0, 8)}</td>
                      <td>{o.type}</td>
                      <td>{o.products?.name || (o.type === 'custom' ? 'Custom piece' : '—')}</td>
                      <td>{o.total_ngn ? naira(o.total_ngn) : '—'}</td>
                      <td>{naira(o.paid_ngn || 0)}</td>
                      <td>{o.stage}</td>
                      <td><Badge s={o.status} /></td>
                      <td style={{ opacity: .6 }}>{o.due_date || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Custom order details */}
          {orders?.filter((o) => o.type === 'custom' && o.details).map((o) => (
            <div className="panel" key={`detail-${o.id}`} style={{ marginTop: 20 }}>
              <p className="client-section-title">Tailoring details · {o.id.slice(0, 8)}</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px,1fr))', gap: 0 }}>
                {Object.entries({ ...o.details, ...o.measurements }).map(([k, v]) =>
                  v ? (
                    <div className="kv" key={k}>
                      <span style={{ textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                      <span>{String(v)}</span>
                    </div>
                  ) : null
                )}
              </div>
              {o.inspiration_urls?.length > 0 && (
                <div>
                  <p className="client-section-title" style={{ marginTop: 20 }}>Inspiration images</p>
                  <div className="thumbs">
                    {o.inspiration_urls.map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer">
                        <img src={u} alt="Inspiration" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Fittings tab */}
      {tab === 'fittings' && (
        <div>
          {fittings.length === 0
            ? <p className="muted">No fitting appointments on record.</p>
            : fittings.map((b) => (
              <div className="kv" key={b.id}>
                <span>{b.type}</span>
                <span>{new Date(`${b.date}T00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {b.slot} <Badge s={b.status} /></span>
              </div>
            ))
          }
        </div>
      )}

      {/* Media tab */}
      {tab === 'media' && (
        <div>
          {media.length === 0
            ? <p className="muted">No fitting media uploaded for this client.</p>
            : (
              <div className="media-grid">
                {media.map((m) =>
                  m.kind === 'video'
                    ? <video key={m.id} src={m.url} controls preload="metadata" />
                    : <a key={m.id} href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt={m.caption || 'Fitting'} /></a>
                )}
              </div>
            )
          }
        </div>
      )}
    </div>
  )
}

/* ── main Clients page ── */
export default function Clients() {
  const [clients, setClients] = useState([])
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState(null)
  const [err, setErr] = useState('')

  const load = () =>
    api('/admin/clients').then(setClients).catch((e) => setErr(e.message))

  useEffect(() => { load() }, [])

  const shown = useMemo(() =>
    !q ? clients : clients.filter((c) =>
      `${c.full_name || ''} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(q.toLowerCase())
    ), [clients, q])

  const handleUpdated = (updated) => {
    if (updated === null) {
      // deleted
      setClients((prev) => prev.filter((c) => c.id !== selected?.id))
      setSelected(null)
    } else {
      setClients((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)))
      setSelected((s) => s ? { ...s, ...updated } : s)
    }
  }

  return (
    <Page
      kicker="Client relationship management"
      title="Clients"
      actions={
        <span style={{ fontSize: 13, opacity: .6 }}>
          {clients.length} client{clients.length !== 1 ? 's' : ''}
        </span>
      }
    >
      {err && <p className="err" style={{ marginBottom: 20 }}>{err}</p>}

      {/* Search */}
      <div className="client-search">
        <label className="field">
          <span>Search clients</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, email or phone…"
          />
        </label>
        {q && (
          <button className="pill" onClick={() => setQ('')}>Clear</button>
        )}
      </div>

      {/* Client list */}
      {shown.length === 0 && (
        <p className="muted">{q ? 'No clients match your search.' : 'No clients yet.'}</p>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {shown.map((c) => (
          <div
            className="client-card"
            key={c.id}
            style={{ cursor: 'pointer', borderColor: selected?.id === c.id ? 'var(--gold)' : undefined }}
            onClick={() => setSelected(c)}
          >
            <div className="client-card-head">
              <div className="client-avatar">{initials(c.full_name)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{c.full_name || 'Unnamed client'}</h3>
                <p style={{ fontSize: 13, opacity: .6, margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.email}{c.phone ? ` · ${c.phone}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {c.role === 'admin' && <Badge s="active">Admin</Badge>}
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ opacity: .4 }}>
                  <path d="M5 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Detail modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title=""
      >
        {selected && (
          <ClientDetail
            client={selected}
            onClose={() => setSelected(null)}
            onUpdated={handleUpdated}
          />
        )}
      </Modal>
    </Page>
  )
}

