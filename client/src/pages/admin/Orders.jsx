import { useEffect, useMemo, useState } from 'react'
import { api, uploadMedia } from '../../lib/api'
import { STAGES } from '../../lib/constants'
import { naira } from '../../lib/format'
import { Page, Badge, Modal, Fld, Tabs } from '../../components/admin/Ui'

const STATUSES = ['requested', 'quoted', 'pending_payment', 'deposit_paid', 'paid', 'confirmed', 'completed', 'cancelled']
const FILTERS = {
  All: () => true,
  'New requests': (o) => o.status === 'requested',
  'Awaiting payment': (o) => ['quoted', 'pending_payment', 'deposit_paid'].includes(o.status),
  'Paid / in production': (o) => ['paid', 'confirmed'].includes(o.status),
  Completed: (o) => o.status === 'completed',
}

function Detail({ order, mats, reload }) {
  const sync = () => ({ stage: order.stage, status: order.status, assigned_to: order.assigned_to || '', due_date: order.due_date || '', total_ngn: order.total_ngn || '' })
  const [f, setF] = useState(sync)
  useEffect(() => setF(sync()), [order.stage, order.status, order.total_ngn, order.assigned_to, order.due_date])
  const [notify, setNotify] = useState(false)
  const [rows, setRows] = useState([{ material_id: '', qty: '' }])
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const run = async (fn, ok) => { setErr(''); setMsg(''); setBusy(true); try { await fn(); if (ok) setMsg(ok); await reload() } catch (e) { setErr(e.message) } setBusy(false) }

  const save = () => run(() => api(`/admin/orders/${order.id}`, { method: 'PATCH', body: { ...f, notify, total_ngn: f.total_ngn === '' ? null : Number(f.total_ngn), due_date: f.due_date || null } }).then((o) => { if (notify && o.notified) setMsg(o.notified.status === 'sent' ? 'Saved. Client notified.' : `Saved. Not notified: ${o.notified.error || o.notified.skipped}`) }), '')
  const confirm = () => run(() => api(`/admin/orders/${order.id}/confirm`, { method: 'POST', body: { materials: rows.filter((r) => r.material_id && Number(r.qty) > 0).map((r) => ({ material_id: r.material_id, qty: Number(r.qty) })) } }), 'Order confirmed and materials deducted.')
  const upload = (e) => run(async () => { for (const file of e.target.files) { const m = await uploadMedia(file); await api(`/admin/orders/${order.id}/media`, { method: 'POST', body: m }) } }, 'Uploaded to the client’s media vault.')
  const delMedia = (id) => run(() => api(`/admin/media/${id}`, { method: 'DELETE' }), 'Removed.')

  return (
    <div style={{ display: 'grid', gap: 28 }}>
      <div>
        <p className="muted">{order.profiles?.phone ? <a href={`tel:${order.profiles.phone}`}>{order.profiles.phone}</a> : 'No phone on file'} · {order.type === 'custom' ? 'Custom order' : `Ready-to-wear${order.size ? ` · size ${order.size}` : ''}`}</p>
      </div>
      {order.inspiration_urls?.length > 0 && <div className="thumbs" style={{ marginTop: 0 }}>{order.inspiration_urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" /></a>)}</div>}
      <div>{Object.entries({ ...order.details, ...order.measurements }).map(([k, v]) => v ? <div className="kv" key={k}><span style={{ textTransform: 'capitalize' }}>{k}</span><span>{String(v)}</span></div> : null)}</div>

      <div className="row" style={{ gap: 20 }}>
        <Fld label="Price / quote (NGN)"><input inputMode="decimal" value={f.total_ngn} onChange={set('total_ngn')} /></Fld>
        <Fld label="Paid so far"><input value={naira(order.paid_ngn)} disabled /></Fld>
        <Fld label="Stage"><select value={f.stage} onChange={set('stage')}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></Fld>
        <Fld label="Status"><select value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></Fld>
        <Fld label="Assigned to"><input value={f.assigned_to} onChange={set('assigned_to')} /></Fld>
        <Fld label="Due date"><input type="date" value={f.due_date} onChange={set('due_date')} /></Fld>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Setting a price on a new request sends it to “quoted”, and the client can then pay from their dashboard.</p>
      <div className="row" style={{ gap: 24 }}><button className="btn solid" disabled={busy} onClick={save}>Save changes</button><label className="row" style={{ gap: 10, fontSize: 14 }}><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Tell the client about a stage change (SMS/WhatsApp)</label></div>

      <div className="panel">
        <p className="kicker" style={{ marginBottom: 12 }}>Materials (deducted from inventory on confirm)</p>
        {order.materials_deducted ? <p className="muted">Materials were already deducted for this order.</p> : (
          <>
            {rows.map((r, i) => (
              <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }} key={i}>
                <select value={r.material_id} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, material_id: e.target.value } : x)))}><option value="">Material…</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.stock} {m.unit})</option>)}</select>
                <input style={{ width: 90 }} placeholder="Qty" inputMode="decimal" value={r.qty} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
              </div>
            ))}
            <div className="row" style={{ marginTop: 16 }}>
              <button className="pill" onClick={() => setRows([...rows, { material_id: '', qty: '' }])}>+ Material</button>
              <button className="btn solid" disabled={busy} onClick={confirm}>Confirm order</button>
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>Leave empty to use the product’s bill of materials (ready-to-wear). The material cost is booked to Finance automatically.</p>
          </>
        )}
      </div>

      <div className="panel">
        <p className="kicker" style={{ marginBottom: 12 }}>Fitting media vault</p>
        <div className="media-grid" style={{ marginBottom: 16 }}>
          {order.fitting_media?.map((m) => (
            <div key={m.id}>{m.kind === 'video' ? <video src={m.url} controls preload="metadata" /> : <img src={m.url} alt="" />}<button className="pill" style={{ marginTop: 6 }} onClick={() => delMedia(m.id)}>Remove</button></div>
          ))}
        </div>
        <label className="btn" style={{ cursor: 'pointer' }}>Upload photos / videos<input type="file" hidden multiple accept="image/*,video/*" onChange={upload} /></label>
      </div>
      {msg && <p style={{ color: '#8fc9a0' }}>{msg}</p>}
      {err && <p className="err">{err}</p>}
    </div>
  )
}

export default function Orders() {
  const [orders, setOrders] = useState([]); const [mats, setMats] = useState([])
  const [filter, setFilter] = useState('All'); const [q, setQ] = useState(''); const [open, setOpen] = useState(null); const [err, setErr] = useState('')
  const load = () => Promise.all([api('/admin/orders'), api('/admin/materials')]).then(([o, m]) => { setOrders(o); setMats(m) }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const shown = useMemo(() => orders.filter(FILTERS[filter]).filter((o) => !q || `${o.id} ${o.profiles?.full_name || ''}`.toLowerCase().includes(q.toLowerCase())), [orders, filter, q])
  const sel = orders.find((o) => o.id === open)
  return (
    <Page kicker="Order & bespoke request hub" title="Orders">
      <Tabs items={Object.keys(FILTERS)} value={filter} onChange={setFilter} />
      <label className="field" style={{ maxWidth: 360, marginBottom: 32 }}><span>Search</span><input placeholder="Order number or client" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {err && <p className="err">{err}</p>}
      <div className="scroll-x"><table className="tbl">
        <thead><tr><th>Order</th><th>Client</th><th>Type</th><th>Piece</th><th>Total</th><th>Paid</th><th>Stage</th><th>Status</th></tr></thead>
        <tbody>{shown.map((o) => (
          <tr key={o.id} onClick={() => setOpen(o.id)} style={{ cursor: 'pointer' }}>
            <td>{o.id.slice(0, 8)}</td><td>{o.profiles?.full_name || '—'}</td><td>{o.type}</td><td>{o.products?.name || '—'}</td>
            <td>{o.total_ngn ? naira(o.total_ngn) : '—'}</td><td>{naira(o.paid_ngn)}</td><td>{o.stage}</td><td><Badge s={o.status} /></td>
          </tr>))}</tbody>
      </table></div>
      {shown.length === 0 && <p className="muted" style={{ marginTop: 16 }}>Nothing here.</p>}
      <Modal open={!!sel} onClose={() => setOpen(null)} title={sel ? `${sel.profiles?.full_name || 'Client'} · ${sel.id.slice(0, 8)}` : ''}>
        {sel && <Detail key={sel.id} order={sel} mats={mats} reload={load} />}
      </Modal>
    </Page>
  )
}
