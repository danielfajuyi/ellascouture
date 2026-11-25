import { useEffect, useState } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Btn, Field, Msg, Pickers, Select, Seg } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { FABRICS, PAY_METHODS, SILHOUETTES } from '../../lib/constants'
import { naira } from '../../lib/format'
import { CustomerSelect, useTeam } from './parts'
import ItemsEditor, { blankItem, itemsTotal } from './ItemsEditor'
import NewCustomer from './NewCustomer'

// Create an order for a walk-in or existing customer.
export default function NewOrder({ open, onClose, onCreated, clientId }) {
  const toast = useToast(), team = useTeam()
  const init = { client_id: clientId || '', type: 'custom', items: [blankItem()], due_date: '', priority: 'normal', assigned_to: '', internal_notes: '', fabric: '', silhouette: '', deposit: '', method: 'cash', notes: '' }
  const [f, setF] = useState(init), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [nc, setNc] = useState(false), [pick, setPick] = useState(0)
  useEffect(() => { if (open) { setF({ ...init, client_id: clientId || '' }); setErr('') } }, [open])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const total = itemsTotal(f.items)
  const save = async () => {
    setBusy(true); setErr('')
    try {
      const o = await api('/admin/orders', { method: 'POST', body: { client_id: f.client_id, type: f.type, items: f.items, due_date: f.due_date || null, priority: f.priority, assigned_to: f.assigned_to || null, internal_notes: f.internal_notes, details: { fabric: f.fabric, silhouette: f.silhouette, notes: f.notes }, deposit_ngn: Number(f.deposit) || 0, deposit_method: f.method } })
      toast('Order created'); onCreated?.(o); onClose()
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <>
      <Sheet open={open} onClose={onClose} wide title="New order" sub="Walk-in, phone call or WhatsApp request"
        foot={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!f.client_id || !f.items.some((i) => i.name.trim())} onClick={save}>Create order{total > 0 ? ` · ${naira(total)}` : ''}</Btn></>}>
        <div className="vs" style={{ '--g': '18px' }}>
          <div className="hs" style={{ alignItems: 'flex-start' }}><div className="sp" key={pick}><CustomerSelect value={f.client_id} onChange={(v) => setF({ ...f, client_id: v })} /></div><Btn variant="soft" icon="plus" style={{ height: 54 }} onClick={() => setNc(true)}>New</Btn></div>
          <Seg id="ot" value={f.type} onChange={(type) => setF({ ...f, type })} items={[['custom', 'Bespoke'], ['rtw', 'Ready-to-wear']]} />
          <div><div className="card-t" style={{ marginBottom: 10 }}>Items</div><ItemsEditor items={f.items} onChange={(items) => setF({ ...f, items })} /></div>
          {f.type === 'custom' && <div className="vs"><div><div className="card-t" style={{ marginBottom: 8 }}>Silhouette</div><Pickers items={SILHOUETTES} value={f.silhouette} onChange={(v) => setF({ ...f, silhouette: v })} /></div><div><div className="card-t" style={{ marginBottom: 8 }}>Fabric</div><Pickers items={FABRICS} value={f.fabric} onChange={(v) => setF({ ...f, fabric: v })} /></div></div>}
          <div className="fgrid c2"><Field label="Delivery date" type="date" value={f.due_date} onChange={set('due_date')} /><Select label="Assign to" value={f.assigned_to} onChange={set('assigned_to')}><option value="">Unassigned</option>{team.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}</Select></div>
          <div className="hs"><span className="sp"><b>Rush order</b><div className="mute" style={{ fontSize: 13 }}>Flags it across the studio</div></span><Seg id="rush" value={f.priority} onChange={(priority) => setF({ ...f, priority })} items={[['normal', 'Normal'], ['rush', 'Rush']]} /></div>
          {total > 0 && <div className="card flat" style={{ padding: 14 }}><div className="card-t" style={{ marginBottom: 10 }}>Deposit received today (optional)</div><div className="fgrid c2"><Field label="Amount" inputMode="decimal" value={f.deposit} onChange={(e) => setF({ ...f, deposit: e.target.value.replace(/[^\d.]/g, '') })} affix="₦" /><Select label="Method" value={f.method} onChange={set('method')}>{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></div></div>}
          <Area label="Notes for the studio (internal)" value={f.internal_notes} onChange={set('internal_notes')} />
          <Msg>{err}</Msg>
        </div>
      </Sheet>
      <NewCustomer open={nc} onClose={() => setNc(false)} onCreated={(c) => { setF((x) => ({ ...x, client_id: c.id })); setPick((p) => p + 1) }} />
    </>
  )
}
