import { useEffect, useMemo, useState } from 'react'
import Icon from '../../components/ui/Icon'
import ReceiptField from '../../components/ReceiptField'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Avatar, Banner, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, PayBar, Select, Seg, Stat, Switch, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, fmtDate, naira, smsLink, waLink } from '../../lib/format'
import { isLow, poMessage, poTotals, suggestQty } from '../../lib/purchasing'

const STATUS = { draft: ['Draft', 't-mute'], sent: ['Sent', 't-sky'], partial: ['Part received', 't-amber'], received: ['Received', 't-sage'], cancelled: ['Cancelled', 't-rose'] }
const blankItem = () => ({ material_id: '', description: '', unit: '', qty: '', unit_cost_ngn: '' })

/* ---------------------------------- purchase order sheet ---------------------------------- */
function PoSheet({ id, vendors, mats, onClose, onChanged }) {
  const { can } = useAuth(), toast = useToast(), { business } = useConfig()
  const isNew = id === 'new'
  const [po, setPo] = useState(null), [f, setF] = useState({ vendor_id: '', expected_on: '', notes: '', items: [blankItem()] }), [recv, setRecv] = useState({}), [pay, setPay] = useState({ amount: '', method: 'transfer', note: '', receipt_url: '' }), [msg, setMsg] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState('')
  const load = () => api(`/admin/purchase-orders/${id}`).then((d) => { setPo(d); setF({ vendor_id: d.vendor_id || '', expected_on: d.expected_on || '', notes: d.notes || '', items: d.items.map((i) => ({ ...i })) }); setRecv({}) }).catch((e) => setErr(e.message))
  useEffect(() => { setErr(''); setPo(null); if (id && !isNew) load(); else if (isNew) setF({ vendor_id: '', expected_on: '', notes: '', items: [blankItem()] }) }, [id])
  const vendor = vendors.find((v) => v.id === f.vendor_id)
  const locked = po && (po.status === 'received' || po.status === 'cancelled' || po.items.some((i) => Number(i.received_qty) > 0))
  const t = poTotals(f.items.map((i) => ({ ...i, qty: Number(i.qty) || 0, unit_cost_ngn: Number(i.unit_cost_ngn) || 0 })), po?.paid_ngn)
  const text = useMemo(() => msg || poMessage({ po: po || { po_no: 0, expected_on: f.expected_on }, vendor, items: f.items.filter((i) => i.description && Number(i.qty) > 0), business: business.name }), [msg, po, f, vendor])
  useEffect(() => setMsg(''), [id])

  const run = async (key, fn, ok) => { setBusy(key); setErr(''); try { const r = await fn(); if (ok) toast(ok); onChanged(); return r } catch (e) { setErr(e.message) } finally { setBusy('') } }
  const body = () => ({ vendor_id: f.vendor_id || null, expected_on: f.expected_on || null, notes: f.notes, items: f.items.filter((i) => i.description.trim() && Number(i.qty) > 0) })
  const create = () => run('save', async () => { const d = await api('/admin/purchase-orders', { method: 'POST', body: body() }); setPo(d); onClose(d.id) }, 'Purchase order created')
  const save = () => run('save', async () => { setPo(await api(`/admin/purchase-orders/${po.id}`, { method: 'PATCH', body: locked ? { vendor_id: f.vendor_id || null, expected_on: f.expected_on || null, notes: f.notes } : body() })) }, 'Saved')
  const setItem = (i, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }))
  const pickMat = (i, mid) => { const m = mats.find((x) => x.id === mid); setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, material_id: mid, ...(m ? { description: m.name, unit: m.unit, unit_cost_ngn: m.unit_cost_ngn || '', qty: it.qty || suggestQty(m) } : {}) } : it)) })) }
  const send = (channel) => {
    if (!vendor) return
    if (channel === 'whatsapp') window.open(waLink(vendor.phone, text), '_blank')
    else if (channel === 'sms') window.location.href = smsLink(vendor.phone, text)
    else window.location.href = `mailto:${vendor.email}?subject=${encodeURIComponent(`${po.code} from ${business.name}`)}&body=${encodeURIComponent(text)}`
    if (po.status === 'draft') run('sent', async () => setPo(await api(`/admin/purchase-orders/${po.id}`, { method: 'PATCH', body: { status: 'sent' } })), 'Marked as sent')
  }
  const receive = () => run('recv', async () => setPo(await api(`/admin/purchase-orders/${po.id}/receive`, { method: 'POST', body: { lines: po.items.map((i) => ({ item_id: i.id, qty: Number(recv[i.id] ?? (Number(i.qty) - Number(i.received_qty))) })).filter((l) => l.qty > 0) } })).then(() => setRecv({})), 'Stock updated')
  const pays = () => run('pay', async () => { setPo(await api(`/admin/purchase-orders/${po.id}/pay`, { method: 'POST', body: { ...pay, amount: Number(pay.amount), receipt_url: pay.receipt_url || null } })); setPay({ amount: '', method: pay.method, note: '', receipt_url: '' }) }, 'Payment recorded')
  const cancel = () => confirm('Cancel this purchase order?') && run('cancel', async () => setPo(await api(`/admin/purchase-orders/${po.id}`, { method: 'PATCH', body: { status: 'cancelled' } })), 'Cancelled')
  const remove = () => confirm('Delete this draft?') && run('del', async () => { await api(`/admin/purchase-orders/${po.id}`, { method: 'DELETE' }); onClose() }, 'Deleted')

  const [lbl, tone] = po ? STATUS[po.status] : STATUS.draft
  const open = po && ['sent', 'partial', 'draft'].includes(po.status)
  return (
    <Sheet open={!!id} onClose={() => onClose()} wide title={isNew ? 'New purchase order' : po?.code || '…'} sub={po ? `${po.vendors?.name || 'No supplier yet'}` : 'Order fabric and supplies'}
      foot={(isNew || (po && !['cancelled', 'received'].includes(po.status))) && <>{po && po.status === 'draft' && can('inventory.delete') && !locked && <Btn variant="dng" style={{ marginRight: 'auto' }} onClick={remove}>Delete</Btn>}<Btn variant="ghost" onClick={() => onClose()}>Close</Btn><Btn variant="gold" busy={busy === 'save'} disabled={isNew && !body().items.length} onClick={isNew ? create : save}>{isNew ? 'Create draft' : 'Save changes'}</Btn></>}>
      {!isNew && !po ? (err ? <Msg>{err}</Msg> : <Loading rows={2} h={90} />) : (
        <div className="vs" style={{ '--g': '18px' }}>
          {po && <div className="hs wrapx"><Chip tone={tone} dot>{lbl}</Chip>{po.ordered_on && <span className="mute" style={{ fontSize: 13 }}>Sent {fmtDate(po.ordered_on)}</span>}{po.received_on && <span className="mute" style={{ fontSize: 13 }}>Received {fmtDate(po.received_on)}</span>}</div>}
          <div className="fgrid c2"><Select label="Supplier" value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })}><option value="">Choose…</option>{vendors.filter((v) => v.active !== false || v.id === f.vendor_id).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select><Field label="Needed by" type="date" value={f.expected_on} onChange={(e) => setF({ ...f, expected_on: e.target.value })} /></div>

          <div><div className="card-t" style={{ marginBottom: 8 }}>Items</div>
            <div className="items">{f.items.map((it, i) => (
              <div key={it.id || i} className="item" style={{ gridTemplateColumns: 'minmax(0,1fr) 80px 120px 36px' }}>
                {locked ? <div className="full"><b>{it.description}</b> <span className="mute">· {it.qty} {it.unit} · {naira(it.unit_cost_ngn)} each</span></div> : <>
                  <Select label="Material (optional)" value={it.material_id || ''} onChange={(e) => pickMat(i, e.target.value)}><option value="">Other item…</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
                  <Field label="Qty" inputMode="decimal" value={it.qty} onChange={(e) => setItem(i, 'qty', e.target.value.replace(/[^\d.]/g, ''))} />
                  <Field label="Cost each" inputMode="decimal" affix="₦" value={it.unit_cost_ngn} onChange={(e) => setItem(i, 'unit_cost_ngn', e.target.value.replace(/[^\d.]/g, ''))} />
                  <button type="button" className="bt ghost sm ic" style={{ marginTop: 9 }} onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} aria-label="Remove"><Icon n="trash" /></button>
                  <div className="full"><Field label="Description" value={it.description} onChange={(e) => setItem(i, 'description', e.target.value)} /></div></>}
                {po && Number(it.received_qty) > 0 && <div className="full"><Chip sm tone="t-sage" icon="check">{it.received_qty} of {it.qty} received</Chip></div>}
              </div>))}
              {!locked && <Btn size="sm" variant="soft" icon="plus" onClick={() => setF((x) => ({ ...x, items: [...x.items, blankItem()] }))} style={{ width: 'fit-content' }}>Add item</Btn>}
            </div>
            <div className="hs" style={{ marginTop: 12 }}><span className="sp mute">Order total</span><b className="num" style={{ fontSize: 20 }}>{naira(t.ordered)}</b></div>
          </div>
          <Area label="Notes for the supplier" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />

          {po && open && vendor && (
            <div className="card flat vs" style={{ padding: 16, '--g': '10px' }}>
              <div className="card-t">Send to {vendor.name}</div>
              <textarea className="card flat" rows={5} value={text} onChange={(e) => setMsg(e.target.value)} style={{ width: '100%', padding: 12, borderRadius: 14, resize: 'vertical', color: 'var(--fg)', background: 'var(--card2)', border: '1px solid var(--line2)' }} aria-label="Message to supplier" />
              <div className="hs wrapx" style={{ '--g': '8px' }}>
                {vendor.phone && <button className="bt sm" style={{ background: '#25D366', color: '#06210f', borderColor: 'transparent' }} onClick={() => send('whatsapp')}><Icon n="whatsapp" />WhatsApp</button>}
                {vendor.phone && <Btn size="sm" icon="msg" onClick={() => send('sms')}>SMS</Btn>}
                {vendor.email && <Btn size="sm" icon="mail" onClick={() => send('email')}>Email</Btn>}
                {!vendor.phone && !vendor.email && <span className="mute" style={{ fontSize: 13 }}>Add a phone or email to this supplier to send the order.</span>}
              </div>
            </div>
          )}

          {po && ['sent', 'partial'].includes(po.status) && (
            <div className="vs" style={{ '--g': '10px' }}>
              <div className="card-t">Goods arrived?</div>
              {po.items.filter((i) => Number(i.received_qty) < Number(i.qty)).map((i) => { const left = Number(i.qty) - Number(i.received_qty); return (
                <div key={i.id} className="hs"><div className="t sp"><b>{i.description}</b><span className="mute" style={{ display: 'block', fontSize: 12.5 }}>{left} {i.unit} still expected</span></div><div style={{ width: 110 }}><Field label="Arrived" inputMode="decimal" value={recv[i.id] ?? left} onChange={(e) => setRecv({ ...recv, [i.id]: e.target.value.replace(/[^\d.]/g, '') })} /></div></div>) })}
              <Btn variant="pri" icon="check" busy={busy === 'recv'} onClick={receive} style={{ width: 'fit-content' }}>Add to stock</Btn>
              <p className="mute" style={{ fontSize: 12.5 }}>Stock goes up and the material’s cost is averaged with what you already hold.</p>
            </div>
          )}

          {po && po.status !== 'cancelled' && (
            <div className="vs" style={{ '--g': '10px' }}>
              <div className="card-t">Payment to supplier</div>
              <div className="card flat" style={{ padding: 14 }}>
                <div className="hs"><div className="sp"><div className="mute" style={{ fontSize: 12.5 }}>Paid</div><b className="num serif" style={{ fontSize: 24 }}>{naira(po.paid_ngn)}</b></div><div className="tr"><div className="mute" style={{ fontSize: 12.5 }}>You owe now</div><b className="num serif" style={{ fontSize: 24, color: po.totals.owed > 0 ? 'var(--t-rose)' : 'var(--t-sage)' }}>{naira(po.totals.owed)}</b></div></div>
                <div style={{ marginTop: 10 }}><PayBar total={po.totals.ordered} paid={Number(po.paid_ngn)} /></div>
              </div>
              {po.payments.map((p) => <div key={p.id} className="kv2"><span>{fmtDate(p.paid_on)} · {p.method}{p.receipt_url && <> · <a className="link" href={p.receipt_url} target="_blank" rel="noreferrer">receipt</a></>}</span><span className="num">{naira(p.amount_ngn)}</span></div>)}
              {can('finance') && po.totals.balance > 0 && (
                <div className="vs" style={{ '--g': '10px' }}>
                  <div className="fgrid c2"><Field label="Amount paid" inputMode="decimal" affix="₦" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, '') })} /><Select label="Method" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}><option value="transfer">Bank transfer</option><option value="cash">Cash</option><option value="pos">POS</option><option value="other">Other</option></Select></div>
                  <div className="hs wrapx" style={{ '--g': '8px' }}>{po.totals.owed > 0 && <button type="button" className="pick" onClick={() => setPay({ ...pay, amount: String(po.totals.owed) })}>What I owe now</button>}<button type="button" className="pick" onClick={() => setPay({ ...pay, amount: String(po.totals.balance) })}>Full balance</button></div>
                  <ReceiptField value={pay.receipt_url} onChange={(u) => setPay({ ...pay, receipt_url: u })} label="Receipt or transfer slip" />
                  <Btn variant="gold" busy={busy === 'pay'} disabled={!(Number(pay.amount) > 0)} onClick={pays} style={{ width: 'fit-content' }}>Record payment</Btn>
                  <p className="mute" style={{ fontSize: 12.5 }}>Supplier payments are tracked here. The cost reaches your Finance ledger when the fabric is used on an order, so nothing is counted twice.</p>
                </div>)}
            </div>
          )}
          {po && open && !locked && <Btn variant="dng" size="sm" onClick={cancel} style={{ width: 'fit-content' }}>Cancel this order</Btn>}
          <Msg>{err}</Msg>
        </div>
      )}
    </Sheet>
  )
}

/* ---------------------------------- supplier sheet ---------------------------------- */
function VendorSheet({ vendor, onClose, onSaved }) {
  const { can } = useAuth(), toast = useToast(), [f, setF] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { setErr(''); setF(vendor && vendor !== 'new' ? { ...vendor } : { name: '', contact_name: '', phone: '', email: '', address: '', category: '', notes: '', active: true }) }, [vendor])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => { setBusy(true); setErr(''); try { await api(f.id ? `/admin/vendors/${f.id}` : '/admin/vendors', { method: f.id ? 'PATCH' : 'POST', body: f }); toast('Supplier saved'); onSaved(); onClose() } catch (e) { setErr(e.message) } setBusy(false) }
  const del = async () => { if (!confirm(`Delete ${f.name}?`)) return; try { await api(`/admin/vendors/${f.id}`, { method: 'DELETE' }); onSaved(); onClose() } catch (e) { setErr(e.message) } }
  return (
    <Sheet open={!!vendor} onClose={onClose} title={f.id ? 'Edit supplier' : 'New supplier'} foot={<>{f.id && can('inventory.delete') && <Btn variant="dng" style={{ marginRight: 'auto' }} onClick={del}>Delete</Btn>}<Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!f.name?.trim()} onClick={save}>Save</Btn></>}>
      <div className="vs" style={{ '--g': '14px' }}>
        <Field label="Business name" value={f.name || ''} onChange={set('name')} />
        <div className="fgrid c2"><Field label="Contact person" value={f.contact_name || ''} onChange={set('contact_name')} /><Field label="What they supply" value={f.category || ''} onChange={set('category')} hint="e.g. lace, thread, zips" /></div>
        <div className="fgrid c2"><Field label="Phone / WhatsApp" inputMode="tel" value={f.phone || ''} onChange={set('phone')} /><Field label="Email" type="email" value={f.email || ''} onChange={set('email')} /></div>
        <Field label="Address or market stall" value={f.address || ''} onChange={set('address')} />
        <Area label="Notes (prices, terms, quality…)" value={f.notes || ''} onChange={set('notes')} />
        {f.id && <div className="opt" style={{ border: 0, padding: 0 }}><span className="sp"><b>Active supplier</b><span>Inactive suppliers are hidden when you create orders</span></span><Switch on={f.active !== false} onChange={(v) => setF({ ...f, active: v })} label="Active" /></div>}
        <Msg>{err}</Msg>
      </div>
    </Sheet>
  )
}

/* ---------------------------------- page ---------------------------------- */
export default function Purchasing() {
  const { can } = useAuth(), toast = useToast()
  const [tab, setTab] = useState('orders'), [pos, setPos] = useState(null), [vs, setVs] = useState(null), [mats, setMats] = useState([]), [err, setErr] = useState('')
  const [openPo, setOpenPo] = useState(null), [vendor, setVendor] = useState(null), [filter, setFilter] = useState('open'), [busy, setBusy] = useState('')
  const load = () => {
    api('/admin/purchase-orders').then((d) => { setPos(d); setErr('') }).catch((e) => setErr(e.message))
    api('/admin/vendors').then(setVs).catch((e) => setErr(e.message))
    api('/admin/materials').then(setMats).catch(() => {})
  }
  useEffect(() => { load() }, [])
  const onOrder = useMemo(() => new Set((pos || []).filter((p) => ['draft', 'sent', 'partial'].includes(p.status)).flatMap((p) => p.pending_materials || [])), [pos])
  const low = mats.filter(isLow)
  const vendorOf = (id) => vs?.vendors.find((v) => v.id === id)
  const reorder = async (ids) => {
    setBusy(ids ? ids[0] : 'all')
    try { const r = await api('/admin/purchasing/reorder', { method: 'POST', body: ids ? { material_ids: ids } : {} }); toast(r.message || `${r.added} item${r.added === 1 ? '' : 's'} added to ${r.created ? `${r.created} new draft${r.created > 1 ? 's' : ''}` : 'your draft orders'}`); await load(); if (r.pos?.length) setTab('orders') } catch (e) { toast(e.message, { tone: 'rose' }) }
    setBusy('')
  }
  const shown = (pos || []).filter((p) => filter === 'all' || (filter === 'open' ? ['draft', 'sent', 'partial'].includes(p.status) : p.status === filter))
  const needReorder = low.filter((m) => !onOrder.has(m.id))

  return (
    <Page kicker="Fabric & supplies" title="Purchasing" sub="Order from suppliers, receive stock, and see what you owe."
      actions={<><Btn variant="ghost" icon="user" onClick={() => setVendor('new')}>Supplier</Btn><Btn variant="gold" icon="plus" onClick={() => setOpenPo('new')}>New order</Btn></>}>
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load purchasing.">{err}</Banner>}
      <div className="g3" style={{ marginBottom: 18 }}>
        <Stat icon="orders" tone="sky" label="Open orders" value={(pos || []).filter((p) => ['draft', 'sent', 'partial'].includes(p.status)).length} />
        {can('finance') && <Stat icon="alert" tone={vs?.totals.owed ? 'rose' : 'sage'} label="Owed to suppliers" value={vs?.totals.owed || 0} money foot="For goods already received" />}
        <Stat icon="box" tone={needReorder.length ? 'amber' : 'sage'} label="Low stock to reorder" value={needReorder.length} foot={low.length - needReorder.length ? `${low.length - needReorder.length} already on order` : undefined} onClick={() => setTab('reorder')} />
      </div>
      <TabBar id="pu" value={tab} onChange={setTab} items={[['orders', 'Purchase orders', pos?.length || ''], ['reorder', 'Reorder', needReorder.length || ''], ['vendors', 'Suppliers', vs?.vendors.length || '']]} />

      {tab === 'orders' && (!pos ? <Loading rows={3} h={100} /> : (
        <div className="vs" style={{ '--g': '14px' }}>
          <Seg id="pof" value={filter} onChange={setFilter} items={[['open', 'Open'], ['received', 'Received'], ['all', 'All']]} />
          {shown.length === 0 ? <Empty icon="box" title="No purchase orders" text="Create one, or let Reorder build them from your low stock." action={<Btn variant="gold" icon="plus" onClick={() => setOpenPo('new')}>New order</Btn>} /> : (
            <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>{shown.map((p) => { const [l, tn] = STATUS[p.status]; return (
              <Card key={p.id} className="hover" onClick={() => setOpenPo(p.id)}>
                <div className="hs"><b className="sp" style={{ fontSize: 15 }}>{p.code}</b><Chip sm tone={tn} dot>{l}</Chip></div>
                <div style={{ margin: '10px 0 4px', fontWeight: 600 }}>{p.vendors?.name || <span className="mute">No supplier yet</span>}</div>
                <div className="mute ellip" style={{ fontSize: 13 }}>{p.preview.join(', ')}{p.item_count > 3 ? ` +${p.item_count - 3}` : ''}</div>
                <div className="hs" style={{ marginTop: 14 }}><b className="num serif" style={{ fontSize: 22 }}>{naira(p.totals.ordered)}</b><span className="sp" />{p.totals.owed > 0 ? <Chip sm tone="t-rose">{naira(p.totals.owed)} owed</Chip> : p.totals.balance === 0 && p.totals.ordered > 0 ? <Chip sm tone="t-sage" icon="check">Paid</Chip> : null}</div>
                {p.expected_on && <div className="mute" style={{ fontSize: 12.5, marginTop: 6 }}>Needed by {fmtDate(p.expected_on)}</div>}
              </Card>) })}</div>)}
        </div>
      ))}

      {tab === 'reorder' && (
        <div className="vs" style={{ '--g': '14px' }}>
          {needReorder.length > 0 && <div className="hs wrapx"><span className="mute sp">{needReorder.length} item{needReorder.length > 1 ? 's' : ''} at or below the reorder level.</span><Btn variant="gold" icon="plus" busy={busy === 'all'} onClick={() => reorder(null)}>Create draft orders for all</Btn></div>}
          {low.length === 0 ? <Empty icon="check" title="Stock looks healthy" text="Nothing is at or below its reorder level." /> : (
            <Card pad={false}><div style={{ padding: '6px 20px' }}>{low.map((m) => { const v = vendorOf(m.vendor_id), on = onOrder.has(m.id); return (
              <div key={m.id} className="li"><span className="av sm" style={{ '--c': on ? 'var(--t-sky)' : 'var(--t-rose)' }}><Icon n="box" size={14} /></span>
                <div className="t"><b>{m.name}</b><span>{Number(m.stock)} {m.unit} left · reorder at {m.reorder_level} · {v ? v.name : 'no usual supplier'}</span></div>
                {on ? <Chip sm tone="t-sky" icon="check">On order</Chip> : <><span className="mute hide-m" style={{ fontSize: 13 }}>Order {suggestQty(m)} {m.unit}</span><Btn size="sm" variant="soft" busy={busy === m.id} onClick={() => reorder([m.id])}>Reorder</Btn></>}</div>) })}</div></Card>)}
        </div>
      )}

      {tab === 'vendors' && (!vs ? <Loading rows={2} h={120} /> : vs.vendors.length === 0 ? <Empty icon="user" title="No suppliers yet" text="Add the people you buy fabric and supplies from." action={<Btn variant="gold" icon="plus" onClick={() => setVendor('new')}>Add supplier</Btn>} /> : (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(290px,1fr))' }}>{vs.vendors.map((v) => (
          <Card key={v.id} className="hover" onClick={() => setVendor(v)} style={{ opacity: v.active === false ? 0.55 : 1 }}>
            <div className="hs"><Avatar name={v.name} /><div className="t sp" style={{ minWidth: 0 }}><b className="ellip" style={{ display: 'block' }}>{v.name}</b><span className="mute ellip" style={{ fontSize: 13 }}>{v.category || v.contact_name || 'Supplier'}</span></div>{v.phone && <a className="icon-bt" style={{ width: 38, height: 38 }} href={waLink(v.phone)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="WhatsApp"><Icon n="whatsapp" size={17} /></a>}</div>
            <div className="hs wrapx" style={{ marginTop: 14, '--g': '6px' }}><Chip sm tone="t-mute">{v.po_count} order{v.po_count === 1 ? '' : 's'}</Chip><Chip sm tone="t-mute">{v.materials} material{v.materials === 1 ? '' : 's'}</Chip>{v.owed > 0 && can('finance') && <Chip sm tone="t-rose">{naira(v.owed)} owed</Chip>}</div>
            {v.last_order && <div className="mute" style={{ fontSize: 12.5, marginTop: 8 }}>Last order {ago(v.last_order)}</div>}
          </Card>))}</div>))}

      <PoSheet id={openPo} vendors={vs?.vendors || []} mats={mats} onClose={(next) => setOpenPo(typeof next === 'string' ? next : null)} onChanged={load} />
      <VendorSheet vendor={vendor} onClose={() => setVendor(null)} onSaved={load} />
    </Page>
  )
}
