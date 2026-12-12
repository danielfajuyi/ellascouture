import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import Thread from '../../components/ui/Thread'
import InvoiceView from '../../components/InvoiceView'
import { fireConfetti } from '../../components/ui/Confetti'
import { Sheet, Modal } from '../../components/ui/Sheet'
import { Area, Avatar, Btn, Chip, Field, Msg, PayBar, Select, TabBar, Pickers } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api, uploadMedia } from '../../lib/api'
import { PAY_METHODS, STAGES, STAGE_NOTE } from '../../lib/constants'
import { ago, fmtDate, naira, waLink } from '../../lib/format'
import { balance, orderNo, orderTitle, stageIndex } from '../../lib/orders'
import { DueChip, OrderChips, STATUSES } from './parts'
import ItemsEditor, { blankItem, itemsTotal } from './ItemsEditor'
import OrderProfit from './OrderProfit'
import AgreementsPanel from './AgreementsPanel'
import DesignPanel from './DesignPanel'

const EV_TONE = { stage: 'sky', payment: 'sage', media: 'plum', quote: 'amber', created: 'gold', status: 'gold', note: 'gold' }

export default function OrderDrawer({ order, mats, team, onClose, reload, onDeleted, initialTab }) {
  const toast = useToast(), { can } = useAuth(), full = can('orders') // a tailor gets a simpler drawer: stage, brief, measurements, photos
  const [tab, setTab] = useState('overview'), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [f, setF] = useState(null), [items, setItems] = useState([]), [events, setEvents] = useState([])
  const [pay, setPay] = useState({ amount: '', method: 'transfer', note: '' }), [note, setNote] = useState('')
  const [rows, setRows] = useState([{ material_id: '', qty: '' }]), [inv, setInv] = useState(null), [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (!order) return
    setF({ stage: order.stage, status: order.status, assigned_to: order.assigned_to || '', due_date: order.due_date || '', priority: order.priority || 'normal', internal_notes: order.internal_notes || '' })
    setItems(order.items?.length ? order.items.map((i) => ({ ...i })) : [])
  }, [order?.id, order?.stage, order?.status, order?.updated_at, order?.items?.length])
  const loadEvents = () => order && api(`/admin/orders/${order.id}/events`).then(setEvents).catch(() => {})
  useEffect(() => { setTab(initialTab && (initialTab !== 'profit' || can('finance')) ? initialTab : 'overview'); setErr(''); setInv(null); setConfirmDel(false); loadEvents() }, [order?.id])

  const run = async (fn, ok) => { setErr(''); setBusy(true); try { const r = await fn(); if (ok) toast(ok); await reload(); loadEvents(); return r } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  if (!order || !f) return <Sheet open={false} />
  const o = order, total = Number(o.total_ngn || 0), paid = Number(o.paid_ngn || 0), due = balance(o)
  const idx = stageIndex(o.stage), next = STAGES[idx + 1]
  const patch = (body, ok) => run(() => api(`/admin/orders/${o.id}`, { method: 'PATCH', body }), ok)
  const setStage = (stage) => { if (stage === o.stage) return; patch({ stage }, `Moved to ${stage}`).then(() => stage === 'Ready' && fireConfetti()); setF((x) => ({ ...x, stage })) }
  const saveOverview = () => patch({ status: f.status, assigned_to: f.assigned_to, due_date: f.due_date, priority: f.priority, internal_notes: f.internal_notes }, 'Order updated')
  const saveItems = () => patch({ items: items.filter((i) => i.name?.trim()), ...(itemsTotal(items) > 0 ? { total_ngn: itemsTotal(items) } : {}) }, 'Items saved')
  const record = () => run(async () => { const r = await api(`/admin/orders/${o.id}/payments`, { method: 'POST', body: { amount: Number(pay.amount), method: pay.method, note: pay.note } }); setPay({ amount: '', method: pay.method, note: '' }); if (balance(r.order) <= 0) fireConfetti(); return r }, 'Payment recorded')
  const confirm = () => run(async () => {
    const body = { materials: rows.filter((r) => r.material_id && Number(r.qty) > 0).map((r) => ({ material_id: r.material_id, qty: Number(r.qty) })) }
    try { return await api(`/admin/orders/${o.id}/confirm`, { method: 'POST', body }) } catch (e) {
      // Bridal orders need a signed contract. Only an owner may start without one, and must say why (it is logged).
      if (e.code === 'contract_required' && can('contracts.manage')) { const why = window.prompt(`${e.message}\n\nOwner override: why are you starting without a signed contract?`); if (why && why.trim().length >= 5) return api(`/admin/orders/${o.id}/confirm`, { method: 'POST', body: { ...body, override_reason: why.trim() } }) }
      throw e
    }
  }, 'Confirmed · materials deducted')
  const upload = (e) => run(async () => { for (const file of e.target.files) { const m = await uploadMedia(file); await api(`/admin/orders/${o.id}/media`, { method: 'POST', body: m }) } }, 'Added to the customer’s media vault')
  const addNote = () => note.trim() && run(async () => { await api(`/admin/orders/${o.id}/events`, { method: 'POST', body: { title: note } }); setNote('') })
  const openInvoice = () => setInv(true)
  const link = inv ? `${location.origin}/invoice/${inv.share_token}` : ''
  const del = () => run(async () => { await api(`/admin/orders/${o.id}`, { method: 'DELETE' }); onDeleted?.() }, 'Order deleted')
  const cust = o.profiles || {}

  return (
    <>
      <Sheet open onClose={onClose} wide
        head={<div><div className="hs wrapx" style={{ '--g': '8px' }}><span className="oc-code" style={{ font: '800 12px var(--sans)', letterSpacing: '.14em', color: 'var(--fg3)' }}>{orderNo(o)}</span>{o.priority === 'rush' && <span className="rush"><Icon n="flame" />Rush</span>}<DueChip o={o} /></div><h3 style={{ marginTop: 4 }}>{orderTitle(o)}</h3><div className="hs wrapx" style={{ '--g': '6px', marginTop: 8 }}><OrderChips o={o} /></div></div>}
        foot={tab === 'overview' && full ? <><Btn variant="ghost" onClick={onClose}>Close</Btn><Btn variant="pri" busy={busy} onClick={saveOverview}>Save changes</Btn></> : null}>
        <div className="card flat" style={{ padding: 14, marginBottom: 18 }}>
          <div className="hs"><Avatar name={cust.full_name} size="lg" /><div className="t sp" style={{ minWidth: 0 }}><b style={{ fontSize: 16 }}>{cust.full_name || 'Customer'}</b><div className="mute ellip">{can('customers') ? (cust.phone || 'No phone on file') : 'Customer'}</div></div>
            <div className="hs" style={{ '--g': '8px' }}>
              {cust.phone && <a className="icon-bt" style={{ width: 40, height: 40 }} href={`tel:${cust.phone}`} aria-label="Call"><Icon n="phone" size={18} /></a>}
              {cust.phone && <a className="icon-bt" style={{ width: 40, height: 40 }} href={waLink(cust.phone, `Hello ${cust.full_name?.split(' ')[0] || ''}, an update on ${orderNo(o)}: `)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon n="whatsapp" size={18} /></a>}
              {can('customers') && <Link className="icon-bt" style={{ width: 40, height: 40 }} to={`/admin/customers/${o.client_id}`} aria-label="Open profile"><Icon n="user" size={18} /></Link>}
            </div></div>
        </div>
        <TabBar id="od" value={tab} onChange={setTab} items={[['overview', 'Overview'], ...(full ? [['billing', 'Billing', total > 0 && due > 0 ? '₦' : '']] : []), ['design', 'Design'], ['production', 'Production'], ...(can('agreements') ? [['agreements', 'Agreements']] : []), ...(can('finance') ? [['profit', 'Profit']] : []), ['timeline', 'Timeline', events.length || '']]} />
        {err && <div style={{ marginBottom: 14 }}><Msg>{err}</Msg></div>}

        {tab === 'overview' && (
          <div className="vs" style={{ '--g': '18px' }}>
            <div>
              <div className="card-t" style={{ marginBottom: 12 }}>Stage · tap a button to move it</div>
              <Thread stage={o.stage} onPick={setStage} complete={o.status === 'completed'} />
              <p className="mute" style={{ fontSize: 13.5, margin: '14px 0 12px' }}>{STAGE_NOTE[o.stage]}</p>
              {next && o.status !== 'cancelled' && <Btn variant="gold" block iconRight="arrow-r" busy={busy} onClick={() => setStage(next)}>Advance to {next}</Btn>}
            </div>
            {!full && o.due_date && <div className="kv2" style={{ borderTop: 0 }}><span>Delivery date</span><span>{fmtDate(o.due_date)}</span></div>}
            {full && <div className="fgrid c2">
              <Select label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              <Field label="Delivery date" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
              <Select label="Assigned to" value={f.assigned_to} onChange={(e) => setF({ ...f, assigned_to: e.target.value })}><option value="">Unassigned</option>{team.map((t) => <option key={t.id} value={t.name}>{t.name}{t.role ? ` · ${t.role}` : ''}</option>)}</Select>
              <Select label="Priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="normal">Normal</option><option value="rush">Rush</option></Select>
            </div>}
            {full && <Area label="Internal notes (never shown to the customer)" value={f.internal_notes} onChange={(e) => setF({ ...f, internal_notes: e.target.value })} />}
            <div>
              <div className="card-t" style={{ marginBottom: 8 }}>Design brief</div>
              {Object.entries({ ...o.details }).filter(([, v]) => v).map(([k, v]) => <div className="kv2" key={k}><span style={{ textTransform: 'capitalize' }}>{k}</span><span>{String(v)}</span></div>)}
              {Object.keys(o.details || {}).length === 0 && <p className="mute">No design details were added.</p>}
              {o.inspiration_urls?.length > 0 && <div className="mood" style={{ marginTop: 12 }}>{o.inspiration_urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Inspiration" /></a>)}</div>}
            </div>
            <div>
              <div className="card-t" style={{ marginBottom: 8 }}>Measurements on this order</div>
              {Object.entries(o.fit || o.measurements || {}).filter(([, v]) => v).length ? <div className="mchips">{Object.entries(o.fit || o.measurements).filter(([, v]) => v).map(([k, v]) => <span className="mchip" key={k}><span>{k}</span><b>{v}{o.fit ? ' cm' : ''}</b></span>)}</div> : <p className="mute">None attached. <Link className="link" to={`/admin/customers/${o.client_id}`}>Open their measurements</Link></p>}
            </div>
            {full && <><div className="stitch" style={{ margin: 0 }} />
            <div className="hs wrapx">
              <Btn size="sm" variant="ghost" onClick={() => patch({ archived: !o.archived }, o.archived ? 'Restored' : 'Archived')} icon="box">{o.archived ? 'Restore' : 'Archive'}</Btn>
              {o.status !== 'cancelled' && <Btn size="sm" variant="dng" onClick={() => patch({ status: 'cancelled' }, 'Order cancelled')}>Cancel order</Btn>}
              {paid === 0 && can('orders.delete') && (confirmDel ? <><Btn size="sm" variant="dng" onClick={del} busy={busy}>Yes, delete forever</Btn><Btn size="sm" variant="ghost" onClick={() => setConfirmDel(false)}>Keep</Btn></> : <Btn size="sm" variant="dng" icon="trash" onClick={() => setConfirmDel(true)}>Delete</Btn>)}
            </div></>}
          </div>
        )}

        {tab === 'billing' && (
          <div className="vs" style={{ '--g': '20px' }}>
            <div>
              <div className="card-t" style={{ marginBottom: 12 }}>Order items</div>
              <ItemsEditor items={items.length ? items : [blankItem()]} onChange={setItems} />
              <div style={{ marginTop: 12 }}><Btn variant="pri" size="sm" busy={busy} onClick={saveItems}>Save items &amp; price</Btn></div>
              {!items.length && total > 0 && <p className="mute" style={{ fontSize: 13, marginTop: 8 }}>Current quote {naira(total)}. Adding items will set the price from the line total.</p>}
            </div>
            <div className="card flat" style={{ padding: 16 }}>
              <div className="hs"><div className="sp"><div className="mute" style={{ fontSize: 12.5 }}>Paid</div><b className="num serif" style={{ fontSize: 28 }}>{naira(paid)}</b></div><div className="tr"><div className="mute" style={{ fontSize: 12.5 }}>Balance</div><b className="num serif" style={{ fontSize: 28, color: due > 0 ? 'var(--t-rose)' : 'var(--t-sage)' }}>{naira(due)}</b></div></div>
              <div style={{ margin: '12px 0 4px' }}><PayBar total={total} paid={paid} /></div>
              <div className="mute" style={{ fontSize: 12.5 }}>of {total > 0 ? naira(total) : 'no price yet'}</div>
            </div>
            {total > 0 && due > 0 && can('payments.record') && (
              <div className="vs">
                <div className="card-t">Record a payment</div>
                <div className="fgrid c2"><Field label="Amount" inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, '') })} affix="₦" /><Select label="Method" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></div>
                <div className="hs wrapx" style={{ '--g': '8px' }}><button className="pick" onClick={() => setPay({ ...pay, amount: String(due) })}>Full balance</button>{due > 1 && <button className="pick" onClick={() => setPay({ ...pay, amount: String(Math.round(due / 2)) })}>Half</button>}</div>
                <Field label="Note (optional)" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
                <Btn variant="gold" busy={busy} disabled={!(Number(pay.amount) > 0)} onClick={record} icon="check">Record {Number(pay.amount) > 0 ? naira(pay.amount) : 'payment'}</Btn>
              </div>
            )}
            <div className="hs wrapx"><Btn icon="receipt" onClick={openInvoice} busy={busy} disabled={!(total > 0)}>View &amp; share invoice</Btn></div>
            {total === 0 && <p className="mute" style={{ fontSize: 13.5 }}>Add items or a price to create an invoice.</p>}
          </div>
        )}

        {tab === 'production' && (
          <div className="vs" style={{ '--g': '22px' }}>
            {full && <div>
              <div className="card-t" style={{ marginBottom: 10 }}>Materials · deducted from inventory on confirm</div>
              {o.materials_deducted ? <Msg tone="sage">Materials have already been deducted for this order.</Msg> : (
                <div className="vs">
                  {rows.map((r, i) => (
                    <div className="hs" key={i} style={{ alignItems: 'flex-start' }}>
                      <div className="sp"><Select label="Material" value={r.material_id} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, material_id: e.target.value } : x)))}><option value="">Choose…</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.stock} {m.unit})</option>)}</Select></div>
                      <div style={{ width: 96 }}><Field label="Qty" inputMode="decimal" value={r.qty} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} /></div>
                    </div>
                  ))}
                  <div className="hs wrapx"><Btn size="sm" variant="soft" icon="plus" onClick={() => setRows([...rows, { material_id: '', qty: '' }])}>Material</Btn><Btn variant="pri" size="sm" busy={busy} onClick={confirm}>Confirm order &amp; deduct</Btn></div>
                  <p className="mute" style={{ fontSize: 12.5 }}>Leave empty to use the product’s bill of materials. Material cost is booked to Finance automatically.</p>
                </div>
              )}
            </div>}
            <div>
              <div className="card-t" style={{ marginBottom: 10 }}>Fitting media vault · visible to the customer</div>
              <div className="media-grid" style={{ marginBottom: 12 }}>{o.fitting_media?.map((m) => <div key={m.id}>{m.kind === 'video' ? <video src={m.url} controls preload="metadata" /> : <img src={m.url} alt="" />}<button className="x" onClick={() => run(() => api(`/admin/media/${m.id}`, { method: 'DELETE' }), 'Removed')} aria-label="Remove"><Icon n="x" /></button></div>)}</div>
              <label className="drop2"><Icon n="camera" /><b>Upload photos or videos</b><span>The customer is notified instantly</span><input type="file" hidden multiple accept="image/*,video/*" onChange={upload} /></label>
            </div>
          </div>
        )}

        {tab === 'design' && <DesignPanel order={o} />}
        {tab === 'agreements' && can('agreements') && <AgreementsPanel order={o} reload={reload} />}
        {tab === 'profit' && can('finance') && <OrderProfit order={o} />}

        {tab === 'timeline' && (
          <div className="vs" style={{ '--g': '18px' }}>
            <div className="hs" style={{ alignItems: 'flex-start' }}><div className="sp"><Field label="Add a note to the timeline" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} /></div><Btn variant="pri" onClick={addNote} disabled={!note.trim()} style={{ height: 54 }}>Add</Btn></div>
            {events.length === 0 ? <p className="mute">No activity yet.</p> : <div className="tl">{events.map((e) => <div className="tl-i" key={e.id} style={{ '--c': `var(--t-${EV_TONE[e.kind] || 'gold'})` }}><div><b>{e.title}</b><span>{e.detail && `${e.detail} · `}{e.actor && `${e.actor} · `}{ago(e.created_at)}</span></div></div>)}</div>}
          </div>
        )}
      </Sheet>

      {inv && <InvoiceView orderId={o.id} phone={cust.phone} name={cust.full_name} onClose={() => setInv(null)} onChanged={reload} />}
    </>
  )
}
