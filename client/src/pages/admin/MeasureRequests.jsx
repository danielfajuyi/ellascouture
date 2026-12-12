import { useEffect, useState } from 'react'
import { Modal } from '../../components/ui/Sheet'
import { Area, Btn, Chip, Msg, Seg } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, waLink } from '../../lib/format'

const TONE = { pending: ['t-amber', 'Waiting'], submitted: ['t-sage', 'Received'], expired: ['t-mute', 'Expired'], cancelled: ['t-mute', 'Cancelled'] }

// Ask a customer to measure themselves from a link (works for customers without an account too).
export default function MeasureRequests({ client, orderId, onDone }) {
  const toast = useToast()
  const [list, setList] = useState(null), [open, setOpen] = useState(false), [unit, setUnit] = useState('in'), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [made, setMade] = useState(null)
  const load = () => api(`/admin/measurement-requests?client_id=${client.id}`).then(setList).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [client.id])
  const linkOf = (r) => `${location.origin}/measure/${r.token}`
  const msgOf = (r) => `Hello ${(client.full_name || '').split(' ')[0]}, it’s Ella’s Couture. To start your piece, please enter your measurements here. It takes about 10 minutes and the page shows you exactly how to measure: ${linkOf(r)}`
  const create = async () => {
    setBusy(true); setErr('')
    try { const r = await api('/admin/measurement-requests', { method: 'POST', body: { client_id: client.id, order_id: orderId, unit, note } }); setMade(r); load() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const act = async (r, body, ok) => { try { await api(`/admin/measurement-requests/${r.id}`, { method: 'PATCH', body }); toast(ok); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const live = (list || []).filter((r) => ['pending', 'expired'].includes(r.state)).slice(0, 3), recent = (list || []).filter((r) => r.state === 'submitted').slice(0, 1)

  return (
    <div className="card flat" style={{ padding: 16 }}>
      <div className="hs wrapx" style={{ '--g': '10px' }}>
        <div className="sp"><b>Ask them to measure themselves</b><div className="mute" style={{ fontSize: 13 }}>Send a link with a how-to guide. What they enter is saved here, marked to check at the fitting.</div></div>
        <Btn variant="pri" size="sm" icon="share" onClick={() => { setOpen(true); setMade(null); setErr('') }}>Send a link</Btn>
      </div>
      {[...live, ...recent].map((r) => { const [tone, label] = TONE[r.state] || TONE.pending; return (
        <div key={r.id} className="hs wrapx" style={{ '--g': '8px', marginTop: 12 }}>
          <Chip sm tone={tone} dot>{label}</Chip><span className="mute sp" style={{ fontSize: 13 }}>{r.state === 'submitted' ? `Filled in ${ago(r.submitted_at)}` : `Sent ${ago(r.created_at)} by ${r.requested_by_name || 'the studio'}`}</span>
          {r.state === 'pending' && <><Btn size="sm" variant="ghost" onClick={() => { navigator.clipboard?.writeText(linkOf(r)); toast('Link copied') }}>Copy link</Btn>{client.phone && <Btn as="a" size="sm" variant="ghost" icon="whatsapp" href={waLink(client.phone, msgOf(r))} target="_blank" rel="noreferrer">WhatsApp</Btn>}<Btn size="sm" variant="ghost" onClick={() => act(r, { status: 'cancelled' }, 'Cancelled')}>Cancel</Btn></>}
          {r.state === 'expired' && <Btn size="sm" variant="ghost" onClick={() => act(r, { renew: true }, 'Link renewed for 30 days')}>Renew</Btn>}
        </div>) })}
      <Modal open={open} onClose={() => { setOpen(false); onDone?.() }} title={made ? 'Link ready' : 'Request measurements'} sub={client.full_name}
        foot={made ? <Btn variant="gold" onClick={() => { setOpen(false); onDone?.() }}>Done</Btn> : <><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn variant="gold" busy={busy} onClick={create}>Create link</Btn></>}>
        {made ? (
          <div className="vs" style={{ '--g': '12px' }}>
            <p style={{ fontSize: 14 }}>Send this to {(client.full_name || '').split(' ')[0]}. It works for 30 days and can be used once. Any older link for this customer has been switched off.</p>
            <div className="card flat" style={{ padding: 12, wordBreak: 'break-all', fontSize: 13 }}>{linkOf(made)}</div>
            <div className="hs wrapx" style={{ '--g': '8px' }}><Btn icon="copy" onClick={() => { navigator.clipboard?.writeText(linkOf(made)); toast('Link copied') }}>Copy link</Btn>{client.phone && <Btn as="a" variant="gold" icon="whatsapp" href={waLink(client.phone, msgOf(made))} target="_blank" rel="noreferrer">Send on WhatsApp</Btn>}</div>
          </div>
        ) : (
          <div className="vs" style={{ '--g': '14px' }}>
            <div><div className="mute" style={{ fontSize: 13, marginBottom: 6 }}>They will enter measurements in</div><Seg id="mru" value={unit} onChange={setUnit} items={[['in', 'Inches'], ['cm', 'cm']]} /></div>
            <Area label="A note for them (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} hint="Wear light clothing and ask a friend to help." />
            <Msg>{err}</Msg>
          </div>
        )}
      </Modal>
    </div>
  )
}
