import { useEffect, useMemo, useState } from 'react'
import { PayBar, Btn, Card, Chip, Empty, FChips, Field, Loading, Msg, Page, SearchBox, Select, Stat } from '../../components/ui/kit'
import { Sheet } from '../../components/ui/Sheet'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, naira } from '../../lib/format'
import { suggestQty } from '../../lib/purchasing'

const CATS = ['Fabric', 'Lace', 'Thread', 'Zips & buttons', 'Beads & embellishment', 'Lining', 'Packaging', 'Other']
const UNITS = ['yards', 'metres', 'pieces', 'rolls', 'packs', 'spools']
const blank = { name: '', category: 'Fabric', unit: 'yards', stock: '', reorder_level: '', reorder_qty: '', vendor_id: '', unit_cost_ngn: '', notes: '' }

export default function Inventory() {
  const { can } = useAuth(), edits = can('inventory.edit'), toast = useToast(), [list, setList] = useState(null), [q, setQ] = useState(''), [cat, setCat] = useState('all'), [edit, setEdit] = useState(null), [adj, setAdj] = useState(null), [err, setErr] = useState('')
  const [vendors, setVendors] = useState([])
  const load = () => api('/admin/materials').then(setList).catch((e) => setErr(e.message))
  useEffect(() => { load(); if (can('purchasing')) api('/admin/vendors').then((v) => setVendors(v.vendors.filter((x) => x.active !== false))).catch(() => {}) }, [])
  const reorder = async (m) => { try { const r = await api('/admin/purchasing/reorder', { method: 'POST', body: { material_ids: [m.id] } }); toast(r.message || 'Added to a draft purchase order'); } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const low = (m) => Number(m.stock) <= Number(m.reorder_level)
  const shown = useMemo(() => (list || []).filter((m) => (cat === 'all' || (cat === 'low' ? low(m) : m.category === cat)) && (!q || m.name.toLowerCase().includes(q.toLowerCase()))), [list, q, cat])
  const cats = [...new Set((list || []).map((m) => m.category).filter(Boolean))]
  const value = (list || []).reduce((s, m) => s + Number(m.stock) * Number(m.unit_cost_ngn || 0), 0)
  const save = async () => { try { const b = { ...edit, stock: Number(edit.stock) || 0, reorder_level: Number(edit.reorder_level) || 0, reorder_qty: Number(edit.reorder_qty) || 0, unit_cost_ngn: Number(edit.unit_cost_ngn) || 0, vendor_id: edit.vendor_id || null }; delete b.err; delete b.vendors; await api(edit.id ? `/admin/materials/${edit.id}` : '/admin/materials', { method: edit.id ? 'PATCH' : 'POST', body: b }); toast('Saved'); setEdit(null); load() } catch (e) { setEdit({ ...edit, err: e.message }) } }
  const del = async () => { if (!confirm(`Delete ${edit.name}?`)) return; try { await api(`/admin/materials/${edit.id}`, { method: 'DELETE' }); setEdit(null); load() } catch (e) { setEdit({ ...edit, err: e.message }) } }
  return (
    <Page kicker="Studio supplies" title="Inventory" sub="Fabric, lace, thread and trims. Stock is deducted when you confirm an order." actions={edits && <Btn variant="gold" icon="plus" onClick={() => setEdit({ ...blank })}>Add material</Btn>}>
      {err && <Msg>{err}</Msg>}
      <div className="g3" style={{ marginBottom: 20 }}><Stat icon="box" tone="sky" label="Materials" value={(list || []).length} /><Stat icon="alert" tone={(list || []).filter(low).length ? 'rose' : 'sage'} label="Low stock" value={(list || []).filter(low).length} foot="At or below reorder level" />{can('finance') && <Stat icon="wallet" tone="gold" label="Stock value" value={value} money />}</div>
      <div style={{ marginBottom: 12 }}><SearchBox value={q} onChange={setQ} placeholder="Search materials" /></div>
      <FChips value={cat} onChange={setCat} items={[['all', 'All', (list || []).length], ['low', 'Low stock', (list || []).filter(low).length], ...cats.map((c) => [c, c])]} />
      <div style={{ height: 14 }} />
      {!list ? <Loading rows={3} h={120} /> : shown.length === 0 ? <Empty icon="box" title="No materials" text="Add the fabrics and supplies you use." action={<Btn variant="gold" icon="plus" onClick={() => setEdit({ ...blank })}>Add material</Btn>} /> : (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>{shown.map((m) => (
          <Card key={m.id} className={edits ? 'hover' : ''} onClick={() => edits && setEdit({ ...m })}>
            <div className="hs"><div className="sp"><b style={{ fontSize: 16 }}>{m.name}</b><div className="mute" style={{ fontSize: 13 }}>{m.category}</div></div>{low(m) ? <Chip tone="t-rose" dot>Low</Chip> : <Chip tone="t-sage" dot>OK</Chip>}</div>
            <div className="hs" style={{ margin: '14px 0 8px', alignItems: 'baseline' }}><span className="serif num" style={{ fontSize: 34 }}>{Number(m.stock)}</span><span className="mute">{m.unit}</span><span className="sp" /><span className="mute" style={{ fontSize: 12.5 }}>reorder at {m.reorder_level}</span></div>
            <PayBar total={Math.max(1, Number(m.reorder_level) * 3)} paid={Number(m.stock)} tone={low(m) ? 'rose' : 'sage'} />
            <div className="hs" style={{ marginTop: 14 }}><span className="mute" style={{ fontSize: 12.5 }}>{m.unit_cost_ngn != null ? `${naira(m.unit_cost_ngn)} / ${m.unit}` : m.unit}</span><span className="sp" />{edits && low(m) && can('purchasing') && <Btn size="sm" variant="gold" onClick={(e) => { e.stopPropagation(); reorder(m) }}>Reorder {suggestQty(m)}</Btn>}{edits && <Btn size="sm" variant="soft" onClick={(e) => { e.stopPropagation(); setAdj(m) }}>Adjust stock</Btn>}</div>
          </Card>))}</div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit material' : 'Add material'} foot={<>{edit?.id && can('inventory.delete') && <Btn variant="dng" onClick={del} style={{ marginRight: 'auto' }}>Delete</Btn>}<Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="gold" disabled={!edit?.name?.trim()} onClick={save}>Save</Btn></>}>
        {edit && <div className="vs" style={{ '--g': '14px' }}>
          <Field label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <div className="fgrid c2"><Select label="Category" value={edit.category || ''} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</Select><Select label="Unit" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })}>{UNITS.map((c) => <option key={c}>{c}</option>)}</Select></div>
          <div className="fgrid c3">{!edit.id && <Field label="Opening stock" inputMode="decimal" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: e.target.value })} />}<Field label="Reorder level" inputMode="decimal" value={edit.reorder_level} onChange={(e) => setEdit({ ...edit, reorder_level: e.target.value })} /><Field label="Cost per unit" inputMode="decimal" affix="₦" value={edit.unit_cost_ngn} onChange={(e) => setEdit({ ...edit, unit_cost_ngn: e.target.value })} /></div>
          {can('purchasing') && <div className="fgrid c2"><Select label="Usual supplier" value={edit.vendor_id || ''} onChange={(e) => setEdit({ ...edit, vendor_id: e.target.value })}><option value="">None</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select><Field label="Reorder quantity" inputMode="decimal" value={edit.reorder_qty || ''} onChange={(e) => setEdit({ ...edit, reorder_qty: e.target.value })} hint="How much to buy each time" /></div>}
          <Field label="Notes (colour, shade…)" value={edit.notes || ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /><Msg>{edit.err}</Msg>
        </div>}
      </Sheet>
      <Adjust m={adj} onClose={() => setAdj(null)} onDone={() => { setAdj(null); load() }} />
    </Page>
  )
}

function Adjust({ m, onClose, onDone }) {
  const toast = useToast(), [d, setD] = useState(''), [r, setR] = useState(''), [mv, setMv] = useState([]), [err, setErr] = useState('')
  useEffect(() => { if (m) { setD(''); setR(''); setErr(''); api(`/admin/materials/${m.id}/movements`).then(setMv).catch(() => {}) } }, [m?.id])
  const go = async (sign) => { try { await api(`/admin/materials/${m.id}/adjust`, { method: 'POST', body: { delta: sign * Number(d), reason: r || (sign > 0 ? 'Restock' : 'Used / wasted') } }); toast('Stock updated'); onDone() } catch (e) { setErr(e.message) } }
  return (
    <Sheet open={!!m} onClose={onClose} title={m ? `Adjust · ${m.name}` : ''} sub={m ? `${Number(m.stock)} ${m.unit} in stock` : ''}>
      <div className="vs" style={{ '--g': '14px' }}>
        <Field label={`Quantity (${m?.unit})`} inputMode="decimal" value={d} onChange={(e) => setD(e.target.value.replace(/[^\d.]/g, ''))} /><Field label="Reason (optional)" value={r} onChange={(e) => setR(e.target.value)} /><Msg>{err}</Msg>
        <div className="hs"><Btn variant="gold" className="sp" disabled={!(Number(d) > 0)} icon="plus" onClick={() => go(1)}>Add stock</Btn><Btn className="sp" disabled={!(Number(d) > 0)} onClick={() => go(-1)}>Remove</Btn></div>
        <div className="card-t" style={{ marginTop: 8 }}>History</div>
        {mv.length === 0 ? <p className="mute">No movements yet.</p> : mv.map((x) => <div key={x.id} className="kv2"><span>{x.reason}<br /><small className="mute">{ago(x.created_at)}</small></span><span style={{ color: Number(x.delta) > 0 ? 'var(--t-sage)' : 'var(--t-rose)' }}>{Number(x.delta) > 0 ? '+' : ''}{Number(x.delta)}</span></div>)}
      </div>
    </Sheet>
  )
}
