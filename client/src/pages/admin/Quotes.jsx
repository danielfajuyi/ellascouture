import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Sheet'
import { Banner, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, fmtDate, naira, waLink } from '../../lib/format'
import { CustomerSelect } from './parts'

const QS = { draft: ['t-mute', 'Unfinished'], submitted: ['t-amber', 'New'], quoted: ['t-sky', 'Quoted'], booked: ['t-sage', 'Booked'], declined: ['t-mute', 'Declined'], expired: ['t-mute', 'Expired'] }
const AS = { pending: ['t-amber', 'Waiting'], agreed: ['t-sage', 'Agreed'], declined: ['t-rose', 'Declined'], expired: ['t-mute', 'Expired'] }
const KIND = { quote: 'Quote', design: 'Design', contract: 'Contract' }
// "Booked" is not stored: it is simply a quoted request whose order has a deposit in.
const stateOf = (q) => (q.status === 'quoted' && q.order && ['deposit_paid', 'paid', 'confirmed', 'completed'].includes(q.order.status) ? 'booked' : q.status)

export default function Quotes() {
  const { can } = useAuth(), toast = useToast(), nav = useNavigate()
  const [tab, setTab] = useState(can('quotes') ? 'requests' : 'approvals'), [qs, setQs] = useState(null), [ag, setAg] = useState(null), [err, setErr] = useState(''), [flt, setFlt] = useState('open')
  const [conv, setConv] = useState(null), [busy, setBusy] = useState(false)
  const load = () => {
    if (can('quotes')) api('/admin/quote-requests').then((d) => { setQs(d); setErr('') }).catch((e) => setErr(e.message))
    if (can('agreements')) api('/admin/agreements').then(setAg).catch((e) => setErr((x) => x || e.message))
  }
  useEffect(load, [])
  const shown = (qs || []).filter((q) => { const s = stateOf(q); return flt === 'open' ? ['draft', 'submitted', 'quoted'].includes(s) : flt === 'all' ? true : s === flt })
  const newCount = (qs || []).filter((q) => q.status === 'submitted').length, waiting = (ag || []).filter((a) => a.status === 'pending').length
  const setStatus = async (q, status) => { try { await api(`/admin/quote-requests/${q.id}`, { method: 'PATCH', body: { status } }); toast(status === 'declined' ? 'Marked as declined' : 'Updated'); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const convert = async () => {
    setBusy(true)
    try { const r = await api(`/admin/quote-requests/${conv.q.id}/convert`, { method: 'POST', body: { client_id: conv.client, total_ngn: Number(conv.total) || 0, send_quote: conv.send } }); toast(r.agreement ? 'Order created and quote sent for approval' : 'Order created'); setConv(null); load(); nav('/admin/orders') } catch (e) { toast(e.message, { tone: 'rose' }) }
    setBusy(false)
  }
  const piece = (q) => [q.inputs?.occasion, q.inputs?.silhouette, q.inputs?.fabric].filter(Boolean).join(' · ') || 'No design chosen yet'
  const msg = (q) => (q.status === 'draft' ? `Hello ${(q.name || '').split(' ')[0]}, it’s Ella’s Couture. We noticed you started a quote request but didn’t finish. You can pick up where you left off here: ${location.origin}/quote/${q.token} Happy to help with any questions!` : `Hello ${(q.name || '').split(' ')[0]}, thank you for your quote request at Ella’s Couture. `)

  return (
    <Page kicker="Sales" title="Quotes & approvals" sub="Requests from your website, and everything your customers have been asked to approve or sign.">
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load.">{err}</Banner>}
      <TabBar id="qa" value={tab} onChange={setTab} items={[...(can('quotes') ? [['requests', 'Requests', newCount || '']] : []), ...(can('agreements') ? [['approvals', 'Approvals', waiting || '']] : [])]} />
      {tab === 'requests' && <>
        <div className="hs wrapx" style={{ '--g': '8px', marginBottom: 16 }}>{[['open', 'Open'], ['submitted', 'New'], ['draft', 'Unfinished'], ['booked', 'Booked'], ['all', 'All']].map(([k, l]) => <button key={k} className={`pick ${flt === k ? 'on' : ''}`} onClick={() => setFlt(k)}>{l}</button>)}</div>
        {!qs ? <Loading rows={3} h={150} /> : shown.length === 0 ? <Empty icon="receipt" title="No requests here" text="Requests from the Get a quote page on your website appear here, including ones people started and didn’t finish." /> :
          <div className="g2" style={{ alignItems: 'start' }}>{shown.map((q) => { const s = stateOf(q), [tone, label] = QS[s] || QS.draft; return (
            <Card key={q.id}>
              <div className="hs"><b className="sp" style={{ fontSize: 16 }}>{q.name}</b><Chip sm tone={tone} dot>{label}</Chip></div>
              <div className="mute" style={{ fontSize: 13.5, marginTop: 4 }}>{piece(q)}{(q.inputs?.pieces || 1) > 1 ? ` · ${q.inputs.pieces} pieces` : ''}</div>
              {q.estimate_low != null && <div style={{ marginTop: 10 }}><span className="mute" style={{ fontSize: 12.5 }}>Estimate shown to them</span><div className="num" style={{ fontWeight: 700 }}>{naira(q.estimate_low)} – {naira(q.estimate_high)}</div></div>}
              <div className="mute" style={{ fontSize: 13, marginTop: 10, lineHeight: 1.6 }}>
                {q.event_date && <div><Icon n="calendar" size={14} /> {q.inputs?.event_name || 'Event'} · {fmtDate(q.event_date)}</div>}
                <div>{[q.phone, q.email].filter(Boolean).join(' · ')}</div>
                <div>{s === 'draft' ? `Last active ${ago(q.updated_at)}` : `Sent ${ago(q.submitted_at || q.created_at)}`}{q.source ? ` · via ${q.source}` : ''}</div>
                {q.inputs?.notes && <div style={{ marginTop: 6, color: 'var(--fg)' }}>“{q.inputs.notes}”</div>}
              </div>
              {(q.inspiration_urls || []).length > 0 && <div className="hs" style={{ '--g': '6px', marginTop: 10 }}>{q.inspiration_urls.slice(0, 5).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" style={{ width: 52, height: 64, objectFit: 'cover', borderRadius: 8 }} /></a>)}</div>}
              {q.order && <div style={{ marginTop: 10, fontSize: 13.5 }}><Link className="link" to="/admin/orders">{q.order.code}</Link> · {q.order.status.replace('_', ' ')}{q.order.total_ngn ? ` · ${naira(q.order.total_ngn)}` : ''}</div>}
              <div className="hs wrapx" style={{ '--g': '6px', marginTop: 12 }}>
                {q.phone && <Btn as="a" size="sm" variant="ghost" icon="whatsapp" href={waLink(q.phone, msg(q))} target="_blank" rel="noreferrer">WhatsApp</Btn>}
                {!q.order && s !== 'declined' && <Btn size="sm" variant="pri" icon="plus" onClick={() => setConv({ q, client: q.client_id || '', total: '', send: true })}>Create order</Btn>}
                {!q.order && ['draft', 'submitted'].includes(q.status) && <Btn size="sm" variant="ghost" onClick={() => setStatus(q, 'declined')}>Decline</Btn>}
              </div>
            </Card>
          ) })}</div>}
      </>}
      {tab === 'approvals' && (!ag ? <Loading rows={3} h={90} /> : ag.length === 0 ? <Empty icon="edit" title="Nothing sent yet" text="Send a quote, design approval or contract from an order’s Agreements tab." /> :
        <div className="vs" style={{ '--g': '10px' }}>{ag.map((a) => { const [tone, label] = AS[a.status] || AS.pending; return (
          <Card key={a.id}>
            <div className="hs wrapx"><b className="sp">{KIND[a.kind]} · {a.order_code}</b><Chip sm tone={tone} dot>{label}</Chip></div>
            <div className="mute" style={{ fontSize: 13.5, marginTop: 4 }}>{a.client_name || 'Customer'} · sent {ago(a.sent_at)}{a.status === 'agreed' ? ` · ${a.signer_name ? `signed by ${a.signer_name}` : 'approved'} ${ago(a.responded_at)}` : ''}{a.change_request ? ` · wants changes: “${a.change_request}”` : ''}</div>
          </Card>) })}</div>)}

      <Modal open={!!conv} onClose={() => setConv(null)} title="Create an order" sub={conv ? `From ${conv.q.name}’s request` : ''}
        foot={<><Btn variant="ghost" onClick={() => setConv(null)}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!conv?.client} onClick={convert}>{Number(conv?.total) > 0 && conv?.send ? 'Create and send quote' : 'Create order'}</Btn></>}>
        {conv && <div className="vs" style={{ '--g': '14px' }}>
          <CustomerSelect value={conv.client} onChange={(v) => setConv({ ...conv, client: v })} />
          <p className="mute" style={{ fontSize: 13 }}>Not in the list? Add them on the Customers page first (walk-in customers are fine), then come back.</p>
          {conv.q.estimate_low != null && <p className="mute" style={{ fontSize: 13 }}>They saw an estimate of {naira(conv.q.estimate_low)} – {naira(conv.q.estimate_high)}.</p>}
          <Field label="Price (₦), leave empty to quote later" inputMode="numeric" value={conv.total} onChange={(e) => setConv({ ...conv, total: e.target.value.replace(/[^\d]/g, '') })} />
          {Number(conv.total) > 0 && <label className="hs" style={{ '--g': '10px', cursor: 'pointer' }}><input type="checkbox" checked={conv.send} onChange={(e) => setConv({ ...conv, send: e.target.checked })} style={{ width: 18, height: 18 }} /><span style={{ fontSize: 14 }}>Send the quote to the customer for approval now</span></label>}
        </div>}
      </Modal>
    </Page>
  )
}
