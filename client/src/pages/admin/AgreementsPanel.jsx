import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import EventTimeline from '../../components/EventTimeline'
import { Modal } from '../../components/ui/Sheet'
import { Area, Btn, Chip, Field, Msg, Select, Switch } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, fmtDate, naira } from '../../lib/format'

const KIND = { quote: 'Quote', design: 'Design sign-off', contract: 'Contract' }
const TONE = { pending: 't-amber', agreed: 't-sage', declined: 't-rose', expired: 't-mute', superseded: 't-mute' }
const LABEL = { pending: 'Waiting', agreed: 'Agreed', declined: 'Declined', expired: 'Expired', superseded: 'Replaced' }
const MS = [['measurements_by', 'Measurements in'], ['start_by', 'Book and pay deposit'], ['first_fitting', 'First fitting'], ['final_fitting', 'Final fitting'], ['ready', 'Ready']]

// One place for an order's event date, its countdown, and everything the client has been asked to approve or sign.
export default function AgreementsPanel({ order, reload }) {
  const { can } = useAuth(), toast = useToast()
  const [data, setData] = useState(null), [tl, setTl] = useState(null), [templates, setTemplates] = useState([]), [err, setErr] = useState(''), [busy, setBusy] = useState('')
  const [ev, setEv] = useState({ event_date: order.event_date || '', event_name: order.event_name || '', requires_contract: Boolean(order.requires_contract) }), [adj, setAdj] = useState(null)
  const [rec, setRec] = useState(null), [view, setView] = useState(null), [tpl, setTpl] = useState('')
  const total = Number(order.total_ngn || 0), walkIn = Boolean(order.profiles?.walk_in)
  const load = () => {
    api(`/admin/orders/${order.id}/agreements`).then(setData).catch((e) => setErr(e.message))
    api(`/admin/orders/${order.id}/timeline`).then(setTl).catch(() => {})
    if (can('agreements')) api('/admin/contract-templates').then((t) => { const a = t.filter((x) => x.active); setTemplates(a); setTpl((s) => s || a.find((x) => x.is_default)?.id || a[0]?.id || '') }).catch(() => {})
  }
  useEffect(load, [order.id, order.event_date, order.total_ngn])
  const run = async (key, fn, ok) => { setBusy(key); setErr(''); try { await fn(); if (ok) toast(ok); load(); reload?.() } catch (e) { setErr(e.message) } setBusy('') }
  const saveEvent = () => run('ev', () => api(`/admin/orders/${order.id}`, { method: 'PATCH', body: { event_date: ev.event_date || '', event_name: ev.event_name, requires_contract: ev.requires_contract } }), 'Event details saved')
  const send = (kind) => run(kind, async () => { const r = await api(`/admin/orders/${order.id}/agreements`, { method: 'POST', body: { kind, template_id: kind === 'contract' ? tpl || undefined : undefined } }); if (r.walk_in) toast('Sent. This customer has no login, so use “Record” once they agree in person.') }, `${KIND[kind]} sent to the customer`)
  const saveAdj = () => run('adj', () => api(`/admin/orders/${order.id}`, { method: 'PATCH', body: { timeline_overrides: Object.fromEntries(Object.entries(adj).filter(([, v]) => v)) } }).then(() => setAdj(null)), 'Dates adjusted')
  const items = data?.items || [], pending = (k) => items.some((a) => a.kind === k && a.status === 'pending')

  return (
    <div className="vs" style={{ '--g': '18px' }}>
      <Msg>{err}</Msg>
      <section className="card flat" style={{ padding: 16 }}>
        <h4 style={{ margin: '0 0 12px' }}>Event</h4>
        <div className="g2" style={{ '--g': '12px' }}>
          <Field label="Event date" type="date" value={ev.event_date} onChange={(e) => setEv({ ...ev, event_date: e.target.value })} />
          <Field label="Event" hint="Wedding, graduation…" value={ev.event_name} onChange={(e) => setEv({ ...ev, event_name: e.target.value })} />
        </div>
        <div className="hs" style={{ marginTop: 12 }}><Switch on={ev.requires_contract} onChange={(v) => setEv({ ...ev, requires_contract: v })} label="Needs a signed contract before production" /><span className="sp" /><Btn variant="pri" size="sm" busy={busy === 'ev'} onClick={saveEvent}>Save</Btn></div>
        {tl?.timeline && <div style={{ marginTop: 16 }}>
          <EventTimeline timeline={tl.timeline} eventName={tl.event_name} staff />
          {can('orders') && !adj && <Btn size="sm" variant="ghost" icon="edit" onClick={() => setAdj(Object.fromEntries(MS.map(([k]) => [k, tl.timeline.milestones.find((m) => m.key === k)?.overridden ? tl.timeline.milestones.find((m) => m.key === k).date : ''])))}>Adjust dates</Btn>}
          {adj && <div className="vs" style={{ '--g': '10px', marginTop: 10 }}>
            <p className="mute" style={{ fontSize: 13 }}>Leave blank to use the automatic date.</p>
            {MS.map(([k, l]) => <Field key={k} label={l} type="date" value={adj[k]} onChange={(e) => setAdj({ ...adj, [k]: e.target.value })} />)}
            <div className="hs" style={{ '--g': '8px' }}><Btn variant="pri" size="sm" busy={busy === 'adj'} onClick={saveAdj}>Save dates</Btn><Btn variant="ghost" size="sm" onClick={() => setAdj(null)}>Cancel</Btn></div>
          </div>}
        </div>}
      </section>

      <section>
        <div className="hs wrapx" style={{ '--g': '8px', marginBottom: 10 }}><h4 style={{ margin: 0 }} className="sp">Agreements</h4>
          <Btn size="sm" icon="receipt" disabled={!(total > 0)} busy={busy === 'quote'} onClick={() => send('quote')}>{pending('quote') ? 'Resend quote' : 'Send quote'}</Btn>
          <Btn size="sm" icon="sparkle" busy={busy === 'design'} onClick={() => send('design')}>{pending('design') ? 'Resend design' : 'Send design'}</Btn>
          <Btn size="sm" icon="edit" disabled={!(total > 0)} busy={busy === 'contract'} onClick={() => send('contract')}>{pending('contract') ? 'Resend contract' : 'Send contract'}</Btn>
        </div>
        {templates.length > 1 && <Select label="Contract template" value={tpl} onChange={(e) => setTpl(e.target.value)}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
        {!(total > 0) && <p className="mute" style={{ fontSize: 13, marginTop: 8 }}>Set a price on the Billing tab to send a quote or contract.</p>}
        {walkIn && <p className="mute" style={{ fontSize: 13, marginTop: 8 }}>This customer has no online account. After they agree in person or on paper, press <b>Record</b>.</p>}
        {data?.requires_contract && !items.some((a) => a.kind === 'contract' && a.status === 'agreed') && <div className="msg" style={{ '--c': 'var(--t-amber)', marginTop: 10 }}><Icon n="alert" /><span>No signed contract yet. Production can’t start until one is signed.</span></div>}
        {data && !items.length && <p className="mute" style={{ marginTop: 14 }}>Nothing sent yet.</p>}
        <div className="vs" style={{ '--g': '10px', marginTop: 12 }}>
          {items.map((a) => (
            <div key={a.id} className="card flat" style={{ padding: 14 }}>
              <div className="hs wrapx" style={{ '--g': '8px' }}><b className="sp">{KIND[a.kind]} <span className="mute" style={{ fontWeight: 500 }}>v{a.version}</span></b><Chip sm tone={TONE[a.status]} dot>{LABEL[a.status]}</Chip></div>
              <div className="mute" style={{ fontSize: 13, marginTop: 4 }}>Sent {ago(a.sent_at)}{a.summary ? ` · ${naira(a.summary.total_ngn)}` : ''}{a.status === 'pending' && a.expires_at ? ` · expires ${fmtDate(a.expires_at.slice(0, 10))}` : ''}</div>
              {a.status === 'agreed' && <div style={{ fontSize: 13.5, marginTop: 6 }}>{a.signer_name ? `Signed by ${a.signer_name}` : 'Approved'} {ago(a.responded_at)}. <span className="mute">{a.consent_text?.startsWith('Recorded by') ? a.consent_text : a.verified ? `Record ${a.fingerprint} verified.` : 'Could not be verified!'}</span></div>}
              {a.status === 'declined' && <div style={{ fontSize: 13.5, marginTop: 6 }}>{a.change_request ? <>Asked for changes: “{a.change_request}”</> : <>Declined{a.decline_reason ? `: “${a.decline_reason}”` : ''}</>}</div>}
              {a.changed && <div className="msg" style={{ '--c': 'var(--t-amber)', marginTop: 8 }}><Icon n="alert" /><span>The {a.changed.field === 'price' ? `price changed since they agreed (was ${naira(a.changed.was)}, now ${naira(a.changed.now)})` : 'event date changed since they signed'}. Send a new one.</span></div>}
              <div className="hs wrapx" style={{ '--g': '6px', marginTop: 10 }}>
                {a.kind === 'contract' && a.status === 'agreed' && <Btn size="sm" variant="ghost" icon="eye" onClick={() => api(`/admin/agreements/${a.id}`).then(setView).catch((e) => setErr(e.message))}>View signed copy</Btn>}
                {a.status === 'pending' && <><Btn size="sm" variant="ghost" onClick={() => setRec({ id: a.id, kind: a.kind, method: 'in_person', note: '', signer: order.profiles?.full_name || '' })}>Record in person / paper</Btn><Btn size="sm" variant="ghost" busy={busy === a.id} onClick={() => run(a.id, () => api(`/admin/agreements/${a.id}/void`, { method: 'POST', body: {} }), 'Withdrawn')}>Withdraw</Btn></>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Modal open={!!rec} onClose={() => setRec(null)} title="Record an agreement" sub="Use this when the customer agreed in person or on a signed paper copy."
        foot={<><Btn variant="ghost" onClick={() => setRec(null)}>Cancel</Btn><Btn variant="gold" busy={busy === 'rec'} onClick={() => run('rec', () => api(`/admin/agreements/${rec.id}/record`, { method: 'POST', body: { method: rec.method, note: rec.note, signer_name: rec.signer } }).then(() => setRec(null)), 'Recorded')}>Record as agreed</Btn></>}>
        {rec && <div className="vs" style={{ '--g': '12px' }}>
          <Select label="How did they agree?" value={rec.method} onChange={(e) => setRec({ ...rec, method: e.target.value })}><option value="in_person">In person at the studio</option><option value="paper">On a signed paper copy</option></Select>
          {(rec.kind === 'contract' || rec.kind === 'quote') && <Field label="Name they signed with" value={rec.signer} onChange={(e) => setRec({ ...rec, signer: e.target.value })} />}
          <Area label="Note (optional)" value={rec.note} onChange={(e) => setRec({ ...rec, note: e.target.value })} />
          <p className="mute" style={{ fontSize: 13 }}>This is saved as “recorded by {`you`}”, not as an online signature.</p>
        </div>}
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.title || 'Signed copy'} sub={view ? `Signed ${view.signer_name ? `by ${view.signer_name} ` : ''}${fmtDate(String(view.responded_at).slice(0, 10))} · record ${view.snapshot_hash?.slice(0, 12)}${view.ip ? ` · IP ${view.ip}` : ''}` : ''}>
        {view && <><div className="sig-paper" style={{ maxHeight: 360 }}>{view.snapshot?.text}</div>{view.signature_image && <img src={view.signature_image} alt="Signature" style={{ marginTop: 12, maxWidth: 260, background: '#fff', borderRadius: 8 }} />}<p className="mute" style={{ fontSize: 12.5, marginTop: 10 }}>{view.consent_text}</p></>}
      </Modal>
    </div>
  )
}
