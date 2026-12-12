import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import Moodboard from '../../components/Moodboard'
import { Modal } from '../../components/ui/Sheet'
import { Btn, Chip, Msg, SearchBox } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'

const KIND = { pattern: 'Pattern', sketch: 'Sketch', swatch: 'Swatch', note: 'Note' }

// Everything about the look of an order: the shared moodboard, and patterns from the studio library.
export default function DesignPanel({ order }) {
  const { can } = useAuth(), toast = useToast()
  const [lib, setLib] = useState(null), [err, setErr] = useState(''), [pick, setPick] = useState(false), [q, setQ] = useState(''), [res, setRes] = useState([]), [busy, setBusy] = useState('')
  const load = () => { if (can('library.view')) api(`/admin/orders/${order.id}/library`).then(setLib).catch((e) => setErr(e.message)) }
  useEffect(load, [order.id])
  useEffect(() => { if (!pick) return; const t = setTimeout(() => api(`/admin/library?q=${encodeURIComponent(q)}`).then((d) => setRes(d.items)).catch(() => {}), 200); return () => clearTimeout(t) }, [pick, q])
  const run = async (key, fn, ok) => { setBusy(key); setErr(''); try { await fn(); if (ok) toast(ok); load() } catch (e) { setErr(e.message) } setBusy('') }
  const attach = (it) => run(it.id, () => api(`/admin/orders/${order.id}/library`, { method: 'POST', body: { library_id: it.id } }), 'Attached')
  const detach = (it) => run(it.id, () => api(`/admin/orders/${order.id}/library/${it.id}`, { method: 'DELETE' }), 'Removed')
  const save = () => run('save', () => api(`/admin/library/from-order/${order.id}`, { method: 'POST', body: {} }), 'Saved to the library')
  const Item = ({ it, action }) => <div className="hs" style={{ '--g': '10px' }}><div className="lib-img" style={{ width: 52, height: 64, borderRadius: 8, flex: 'none' }}>{it.images?.[0] ? <img src={it.images[0]} alt="" /> : <Icon n="layers" />}</div><div className="sp"><b style={{ fontSize: 14 }}>{it.title}</b><div className="mute" style={{ fontSize: 12.5 }}>{KIND[it.kind]}{it.fabric ? ` · ${it.fabric}` : ''}</div>{it.notes && <div className="mute" style={{ fontSize: 12.5 }}>{it.notes.slice(0, 90)}{it.notes.length > 90 ? '…' : ''}</div>}</div>{action}</div>
  return (
    <div className="vs" style={{ '--g': '20px' }}>
      <Msg>{err}</Msg>
      {order.order_kind && order.order_kind !== 'new' && <div className="msg" style={{ '--c': 'var(--t-sky)' }}><Icon n="swap" /><span>{order.order_kind === 'alteration' ? 'Alteration' : 'Repeat order'} of {order.details?.copy_of || 'an earlier order'}. {order.details?.measurement_source ? `Measurements: ${order.details.measurement_source}.` : ''}</span></div>}
      <section><h4 style={{ margin: '0 0 10px' }}>Moodboard</h4><Moodboard orderId={order.id} base="/admin" canManage={can('orders')} /></section>
      {can('library.view') && <section>
        <div className="hs wrapx" style={{ '--g': '8px', marginBottom: 10 }}><h4 className="sp" style={{ margin: 0 }}>From the library</h4>
          {can('library.edit') && <><Btn size="sm" icon="plus" onClick={() => { setPick(true); setQ('') }}>Attach</Btn><Btn size="sm" variant="ghost" busy={busy === 'save'} onClick={save}>Save this design to the library</Btn></>}</div>
        {lib && lib.attached.length === 0 && <p className="mute" style={{ fontSize: 14 }}>Nothing attached yet.</p>}
        <div className="vs" style={{ '--g': '10px' }}>{(lib?.attached || []).map((it) => <Item key={it.id} it={it} action={can('library.edit') && <Btn size="sm" variant="ghost" busy={busy === it.id} onClick={() => detach(it)}>Remove</Btn>} />)}</div>
        {lib?.suggested?.length > 0 && can('library.edit') && <div style={{ marginTop: 16 }}><div className="mute" style={{ fontSize: 13, marginBottom: 8 }}>Suggested for this design</div><div className="vs" style={{ '--g': '10px' }}>{lib.suggested.map((it) => <Item key={it.id} it={it} action={<Btn size="sm" variant="soft" busy={busy === it.id} onClick={() => attach(it)}>Attach</Btn>} />)}</div></div>}
      </section>}
      <Modal open={pick} onClose={() => setPick(false)} title="Attach from the library">
        <div className="vs" style={{ '--g': '12px' }}><SearchBox value={q} onChange={setQ} placeholder="Search patterns, fabrics, notes…" />
          {res.length === 0 && <p className="mute">Nothing found.</p>}
          {res.map((it) => <Item key={it.id} it={it} action={lib?.attached.some((a) => a.id === it.id) ? <Chip sm tone="t-sage">Attached</Chip> : <Btn size="sm" variant="soft" onClick={() => attach(it)}>Attach</Btn>} />)}</div>
      </Modal>
    </div>
  )
}
