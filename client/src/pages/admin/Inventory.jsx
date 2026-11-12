import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { naira, downloadCsv } from '../../lib/format'
import { Page, Kpi, Badge, Modal, Fld } from '../../components/admin/Ui'

const REASONS = ['Purchase', 'Used in production', 'Wastage', 'Stock count correction', 'Other']

function MaterialForm({ m, onDone }) {
  const isNew = !m.id
  const [f, setF] = useState({ name: m.name || '', category: m.category || '', unit: m.unit || 'yards', stock: '', reorder_level: m.reorder_level ?? '', unit_cost_ngn: m.unit_cost_ngn ?? '', notes: m.notes || '' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save() {
    setBusy(true); setErr('')
    try { isNew ? await api('/admin/materials', { method: 'POST', body: f }) : await api(`/admin/materials/${m.id}`, { method: 'PATCH', body: f }); onDone() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="row" style={{ gap: 20 }}>
        <Fld label="Material"><input value={f.name} onChange={set('name')} placeholder="e.g. French lace, white" /></Fld>
        <Fld label="Category"><input value={f.category} onChange={set('category')} placeholder="Fabric, Lace, Zippers…" /></Fld>
        <Fld label="Unit"><input value={f.unit} onChange={set('unit')} placeholder="yards, pcs, packs" /></Fld>
        {isNew && <Fld label="Opening stock"><input inputMode="decimal" value={f.stock} onChange={set('stock')} /></Fld>}
        <Fld label="Reorder at"><input inputMode="decimal" value={f.reorder_level} onChange={set('reorder_level')} /></Fld>
        <Fld label="Cost per unit (NGN)"><input inputMode="decimal" value={f.unit_cost_ngn} onChange={set('unit_cost_ngn')} /></Fld>
      </div>
      <Fld label="Notes"><input value={f.notes} onChange={set('notes')} placeholder="Supplier, colour, etc." /></Fld>
      {err && <p className="err">{err}</p>}
      <div><button className="btn solid" disabled={busy || !f.name} onClick={save}>Save material</button></div>
    </div>
  )
}

function Adjust({ m, onDone }) {
  const [qty, setQty] = useState(''); const [reason, setReason] = useState(REASONS[0]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  async function apply(sign) {
    setBusy(true); setErr('')
    try { await api(`/admin/materials/${m.id}/adjust`, { method: 'POST', body: { delta: sign * Number(qty), reason } }); onDone() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <p className="muted">Currently <b>{m.stock} {m.unit}</b> in stock.</p>
      <div className="row" style={{ gap: 20 }}>
        <Fld label={`Quantity (${m.unit})`}><input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Fld>
        <Fld label="Reason"><select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Fld>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="row"><button className="btn solid" disabled={busy || !Number(qty)} onClick={() => apply(1)}>+ Add stock</button><button className="btn" disabled={busy || !Number(qty)} onClick={() => apply(-1)}>− Remove stock</button></div>
    </div>
  )
}

function History({ m }) {
  const [rows, setRows] = useState(null)
  useEffect(() => { api(`/admin/materials/${m.id}/movements`).then(setRows).catch(() => setRows([])) }, [m.id])
  if (!rows) return <p className="muted">Loading…</p>
  if (!rows.length) return <p className="muted">No stock movements yet.</p>
  return <div>{rows.map((r) => <div className="kv" key={r.id}><span>{new Date(r.created_at).toLocaleString()} · {r.reason}</span><span style={{ color: Number(r.delta) < 0 ? '#e08a7a' : '#8fc9a0' }}>{Number(r.delta) > 0 ? '+' : ''}{r.delta} {m.unit}</span></div>)}</div>
}

export default function Inventory() {
  const [list, setList] = useState([]); const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [lowOnly, setLowOnly] = useState(false)
  const [modal, setModal] = useState(null); const [err, setErr] = useState('')
  const load = () => api('/admin/materials').then(setList).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const isLow = (m) => Number(m.stock) <= Number(m.reorder_level)
  const cats = useMemo(() => ['All', ...new Set(list.map((m) => m.category).filter(Boolean))], [list])
  const shown = list.filter((m) => (cat === 'All' || m.category === cat) && (!lowOnly || isLow(m)) && (!q || m.name.toLowerCase().includes(q.toLowerCase())))
  const value = list.reduce((s, m) => s + Number(m.stock) * Number(m.unit_cost_ngn || 0), 0)
  const done = () => { setModal(null); load() }
  const del = async (m) => { if (!confirm(`Delete “${m.name}”?`)) return; setErr(''); try { await api(`/admin/materials/${m.id}`, { method: 'DELETE' }); load() } catch (e) { setErr(e.message) } }
  const exportCsv = () => downloadCsv('inventory.csv', [['Material', 'Category', 'Unit', 'In stock', 'Reorder at', 'Unit cost (NGN)', 'Value (NGN)'], ...shown.map((m) => [m.name, m.category, m.unit, m.stock, m.reorder_level, m.unit_cost_ngn, Number(m.stock) * Number(m.unit_cost_ngn || 0)])])

  return (
    <Page kicker="Fabric & raw materials" title="Inventory" actions={<><button className="btn" onClick={exportCsv}>Export CSV</button><button className="btn solid" onClick={() => setModal({ type: 'edit', m: {} })}>Add material</button></>}>
      <div className="kpis">
        <Kpi label="Materials" value={list.length} />
        <Kpi label="Low stock" value={list.filter(isLow).length} sub="at or below reorder level" />
        <Kpi label="Stock value" value={naira(value)} sub="stock × cost per unit" />
      </div>
      <div className="row" style={{ gap: 24, marginBottom: 32, alignItems: 'flex-end' }}>
        <Fld label="Search" grow="1 1 240px"><input value={q} onChange={(e) => setQ(e.target.value)} /></Fld>
        <Fld label="Category" grow="0 1 220px"><select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></Fld>
        <label className="row" style={{ gap: 10, paddingBottom: 12 }}><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only</label>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="scroll-x"><table className="tbl">
        <thead><tr><th>Material</th><th>Category</th><th>In stock</th><th>Reorder at</th><th>Cost / unit</th><th>Value</th><th>Status</th><th></th></tr></thead>
        <tbody>{shown.map((m) => (
          <tr key={m.id}><td>{m.name}</td><td>{m.category}</td><td>{m.stock} {m.unit}</td><td>{m.reorder_level}</td><td>{naira(m.unit_cost_ngn)}</td><td>{naira(Number(m.stock) * Number(m.unit_cost_ngn || 0))}</td>
            <td>{isLow(m) ? <Badge s="low">Low</Badge> : <Badge s="ok">OK</Badge>}</td>
            <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <button className="pill" onClick={() => setModal({ type: 'adjust', m })}>Adjust</button>
              <button className="pill" onClick={() => setModal({ type: 'history', m })}>History</button>
              <button className="pill" onClick={() => setModal({ type: 'edit', m })}>Edit</button>
              <button className="pill" onClick={() => del(m)}>Delete</button></div></td></tr>
        ))}</tbody>
      </table></div>
      {shown.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No materials found.</p>}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? { edit: modal.m?.id ? 'Edit material' : 'New material', adjust: `Adjust · ${modal.m?.name}`, history: `History · ${modal.m?.name}` }[modal.type] : ''}>
        {modal?.type === 'edit' && <MaterialForm key={modal.m.id || 'new'} m={modal.m} onDone={done} />}
        {modal?.type === 'adjust' && <Adjust m={modal.m} onDone={done} />}
        {modal?.type === 'history' && <History m={modal.m} />}
      </Modal>
    </Page>
  )
}
