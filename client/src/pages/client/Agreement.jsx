import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import SignaturePad from '../../components/SignaturePad'
import { Area, Btn, Card, Chip, Field, Loading, Msg, Page } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { fmtDate, naira } from '../../lib/format'
import { useClient } from './ClientLayout'
import PaySheet from './PaySheet'

const TITLE = { quote: 'Your quote', design: 'Approve your design', contract: 'Your agreement' }
const AGREE = { quote: 'Accept this quote', design: 'Approve this design', contract: 'Sign this agreement' }
const STATUS = { pending: ['t-amber', 'Waiting for you'], agreed: ['t-sage', 'Agreed'], declined: ['t-rose', 'Not agreed'], expired: ['t-mute', 'Expired'], superseded: ['t-mute', 'Replaced'] }

export default function Agreement() {
  const { id } = useParams(), { reload } = useClient()
  const [a, setA] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [consent, setConsent] = useState(false), [name, setName] = useState(''), [sig, setSig] = useState(null)
  const [mode, setMode] = useState(null), [reason, setReason] = useState(''), [pay, setPay] = useState(null)
  const load = () => api(`/agreements/${id}`).then((d) => { setA(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [id])
  if (err && !a) return <Page><Msg>{err}</Msg></Page>
  if (!a) return <Page><Loading rows={3} h={160} /></Page>
  const s = a.snapshot || {}, open = a.status === 'pending', [tone, label] = STATUS[a.status] || STATUS.pending
  const send = async (action) => {
    setBusy(action); setErr('')
    try { await api(`/agreements/${id}/respond`, { method: 'POST', body: { action, consent, typed_name: name, signature_image: sig, reason } }); await load(); reload?.(); setMode(null) } catch (e) { setErr(e.message) }
    setBusy('')
  }
  return (
    <Page back={<Link className="back no-print" to={a.order ? `/dashboard/orders/${a.order.id}` : '/dashboard/orders'}><Icon n="arrow-l" size={16} />Back to your order</Link>}
      kicker={a.order_code} title={TITLE[a.kind]} actions={<><Chip tone={tone} dot>{label}</Chip>{a.kind === 'contract' && <Btn className="no-print" icon="print" onClick={() => window.print()}>Print</Btn>}</>}>
      <div className="g-main" style={{ alignItems: 'start' }}>
        <div className="vs" style={{ '--g': '16px' }}>
          {a.kind === 'quote' && (
            <Card title="What’s included" big>
              {(s.items || []).map((i, k) => <div key={k} className="kv2"><span>{i.qty > 1 ? `${i.qty} × ` : ''}{i.name}{(i.fabric || i.colour) && <><br /><small className="mute">{[i.fabric, i.colour].filter(Boolean).join(' · ')}</small></>}</span><span className="num">{i.price ? naira(i.price * i.qty) : '—'}</span></div>)}
              <div className="divider" />
              <div className="kv2"><span>Total</span><b className="num">{naira(s.total_ngn)}</b></div>
              <div className="kv2"><span>Deposit to start ({s.deposit_pct}%)</span><b className="num">{naira(s.deposit_ngn)}</b></div>
              {s.event_date && <div className="kv2"><span>Your event</span><span>{fmtDate(s.event_date)}</span></div>}
              {s.valid_until && <p className="mute" style={{ fontSize: 13, marginTop: 10 }}>This quote is valid until {fmtDate(s.valid_until)}.</p>}
            </Card>
          )}
          {a.kind === 'design' && (
            <Card title="The design" big>
              {Object.entries(s.brief || {}).filter(([, v]) => v).map(([k, v]) => <div key={k} className="kv2"><span style={{ textTransform: 'capitalize' }}>{k}</span><span>{String(v)}</span></div>)}
              {(s.images || []).length > 0 && <div className="dsg-grid" style={{ marginTop: 14 }}>{s.images.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Design reference" loading="lazy" /></a>)}</div>}
            </Card>
          )}
          {a.kind === 'contract' && <Card title={s.title || 'Agreement'} big><div className="sig-paper">{s.text}</div></Card>}
        </div>

        <div className="vs" style={{ '--g': '16px' }}>
          {open ? (
            <Card title={mode === 'changes' ? 'What would you like changed?' : mode === 'decline' ? 'Decline' : 'Your response'} big>
              {mode === 'changes' || mode === 'decline' ? (
                <div className="vs" style={{ '--g': '12px' }}>
                  <Area label={mode === 'changes' ? 'Tell us what to change' : 'Reason (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
                  <Msg>{err}</Msg>
                  <div className="hs" style={{ '--g': '8px' }}><Btn variant="gold" busy={busy === mode} disabled={mode === 'changes' && reason.trim().length < 3} onClick={() => send(mode)}>{mode === 'changes' ? 'Send to the studio' : 'Decline'}</Btn><Btn variant="ghost" onClick={() => { setMode(null); setErr('') }}>Back</Btn></div>
                </div>
              ) : (
                <div className="vs" style={{ '--g': '14px' }}>
                  <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.55, cursor: 'pointer' }}>
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, accentColor: 'var(--gold)' }} /><span>{a.consent_prompt}</span>
                  </label>
                  {a.needs_name && <Field label="Type your full name to sign" value={name} onChange={(e) => setName(e.target.value)} hint={a.name_on_account ? `As on your account: ${a.name_on_account}` : undefined} autoComplete="name" />}
                  {a.kind === 'contract' && <SignaturePad onChange={setSig} />}
                  <Msg>{err}</Msg>
                  <Btn variant="gold" size="lg" block icon="check" busy={busy === 'agree'} disabled={!consent || (a.needs_name && name.trim().length < 3)} onClick={() => send('agree')}>{AGREE[a.kind]}</Btn>
                  <div className="hs wrapx" style={{ '--g': '8px', justifyContent: 'center' }}><Btn size="sm" variant="ghost" onClick={() => setMode('changes')}>Ask for changes</Btn><Btn size="sm" variant="ghost" onClick={() => setMode('decline')}>Decline</Btn></div>
                  <p className="mute tc" style={{ fontSize: 12.5 }}>{a.expires_at ? `Please respond by ${fmtDate(a.expires_at.slice(0, 10))}. ` : ''}Your name, the date and time are recorded.</p>
                </div>
              )}
            </Card>
          ) : (
            <Card title="Status" big>
              {a.status === 'agreed' && <>
                <p style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Icon n="check" size={18} /><span>{a.kind === 'contract' ? 'Signed' : 'Approved'} on {fmtDate(String(a.responded_at).slice(0, 10))}{a.signer_name ? ` by ${a.signer_name}` : ''}.</span></p>
                <p className="mute" style={{ fontSize: 12.5, marginTop: 10 }}>Record ID {a.fingerprint}. {a.verified ? 'This copy has not been altered since it was sent.' : 'This copy could not be verified. Please contact the studio.'}</p>
                {a.kind === 'quote' && a.order && Number(a.order.paid_ngn) < Number(s.deposit_ngn) && <div style={{ marginTop: 14 }}><Btn variant="gold" icon="card" block onClick={() => setPay({ ...a.order, items: s.items })}>Pay your deposit · {naira(Math.max(0, s.deposit_ngn - Number(a.order.paid_ngn || 0)))}</Btn><p className="mute" style={{ fontSize: 12.5, marginTop: 8 }}>Production starts once your deposit is paid.</p></div>}
              </>}
              {a.status === 'declined' && <p>{a.change_request ? `You asked for changes: “${a.change_request}”. The studio will send an updated version.` : 'You declined this. Message the studio if you change your mind.'}</p>}
              {a.status === 'expired' && <p>This expired. Please ask the studio to send it again.</p>}
            </Card>
          )}
        </div>
      </div>
      <PaySheet order={pay} deposit={s.deposit_ngn} onClose={() => setPay(null)} onDone={() => { setPay(null); load(); reload?.() }} />
    </Page>
  )
}
