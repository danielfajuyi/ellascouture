import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Split from '../components/Split'
import { useAuth } from '../context/AuthContext'
import { api, uploadImage } from '../lib/api'
import { fmtDate, naira } from '../lib/format'

const STEPS = ['Your piece', 'Your event', 'About you', 'Inspiration', 'Review']
const today = () => new Date().toISOString().slice(0, 10)

function Pills({ items, value, onChange, label }) {
  return <div><p className="kicker" style={{ marginBottom: 12 }}>{label}</p><div className="row" style={{ gap: 10 }}>{items.map((i) => <button type="button" key={i} className={`pill ${i === value ? 'on' : ''}`} onClick={() => onChange(i === value ? '' : i)}>{i}</button>)}</div></div>
}

// A range, never a promise: the studio confirms the real price after seeing your details.
function EstimateCard({ est, opts }) {
  if (!opts?.enabled) return null
  if (!est) return <div className="panel" style={{ marginTop: 32 }}><p className="muted" style={{ margin: 0 }}>Choose a silhouette, fabric, occasion and sleeve to see a rough price range.</p></div>
  if (!est.ok) return null
  return (
    <div className="panel" style={{ marginTop: 32 }}>
      <p className="kicker">Rough estimate</p>
      <p className="h2" style={{ margin: '6px 0 10px' }}>{naira(est.low)} – {naira(est.high)}</p>
      <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
        This is a guide, not a final price. We confirm your exact quote after reviewing your details. A deposit of {est.depositPct}% secures your booking.
        {est.rush && ' Your date is close, so this includes a rush-production allowance.'}
      </p>
      {est.tooSoon && <p style={{ margin: '12px 0 0', color: '#c0503a', fontSize: 14 }}>That date is very close. We may not be able to make a new custom piece in time. Send your request and we’ll talk through the options.</p>}
      {est.startBy && !est.tooSoon && est.startBy >= today() && <p style={{ margin: '12px 0 0', fontSize: 14 }}>To stay comfortably on schedule, book by <b>{fmtDate(est.startBy)}</b>.</p>}
    </div>
  )
}

export default function Quote() {
  const { token: urlToken } = useParams(), nav = useNavigate(), { user, profile } = useAuth()
  const [opts, setOpts] = useState(null), [step, setStep] = useState(0), [token, setToken] = useState(urlToken || ''), [loaded, setLoaded] = useState(!urlToken)
  const [i, setI] = useState({ silhouette: '', fabric: '', occasion: '', sleeve: '', addons: [], pieces: 1, event_date: '', event_name: '', notes: '' })
  const [c, setC] = useState({ name: '', phone: '', email: '' }), [images, setImages] = useState([]), [uploading, setUploading] = useState(false)
  const [est, setEst] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(null), [sent, setSent] = useState(false)
  const set = (k) => (v) => setI((s) => ({ ...s, [k]: v }))
  useEffect(() => { document.title = 'Get a quote · Ella’s Couture'; api('/quote/options').then(setOpts).catch(() => setOpts({ available: false })) }, [])
  useEffect(() => { if (user && profile) setC((s) => ({ name: s.name || profile.full_name || '', phone: s.phone || profile.phone || '', email: s.email || user.email || '' })) }, [user, profile])
  useEffect(() => {
    if (!urlToken) return
    api(`/quote-requests/${urlToken}`).then((d) => {
      if (d.status !== 'draft') { setSent(true); return }
      setI((s) => ({ ...s, ...d.inputs, addons: d.inputs?.addons || [], event_date: d.inputs?.event_date || '', event_name: d.inputs?.event_name || '', notes: d.inputs?.notes || '' }))
      setC({ name: d.name || '', phone: d.phone || '', email: d.email || '' }); setImages(d.inspiration_urls || []); setStep(Math.min(4, Math.max(3, d.last_step || 3)))
    }).catch((e) => setErr(e.message)).finally(() => setLoaded(true))
  }, [urlToken])

  // Live estimate while choosing (the price list never leaves the server).
  const seq = useRef(0)
  useEffect(() => {
    if (!opts?.enabled || !(i.silhouette && i.fabric && i.occasion && i.sleeve)) { setEst(null); return }
    const n = ++seq.current
    const t = setTimeout(() => api('/quote/estimate', { method: 'POST', body: { inputs: { ...i, event_date: i.event_date || null } } }).then((r) => { if (n === seq.current) setEst(r) }).catch(() => {}), 300)
    return () => clearTimeout(t)
  }, [opts, i.silhouette, i.fabric, i.occasion, i.sleeve, i.addons, i.pieces, i.event_date]) // eslint-disable-line

  const save = async (nextStep, submit = false) => {
    setBusy(true); setErr('')
    try {
      const r = await api('/quote-requests', { method: 'POST', body: { token: token || undefined, step: nextStep, name: c.name, phone: c.phone, email: c.email, inputs: { ...i, event_date: i.event_date || null }, inspiration_urls: images, submit, source: document.referrer ? new URL(document.referrer).hostname : 'direct' } })
      if (!token) { setToken(r.token); window.history.replaceState(null, '', `/quote/${r.token}`) }
      if (r.estimate) setEst(r.estimate)
      if (submit) setDone(r)
      return true
    } catch (e) { setErr(e.message); return false } finally { setBusy(false) }
  }
  const next = async () => {
    setErr('')
    if (step === 2) { if (!(await save(3))) return }
    else if (step > 2 && token) save(step + 1)
    setStep(step + 1); window.scrollTo({ top: 0 })
  }
  const toggleAddon = (k) => set('addons')(i.addons.includes(k) ? i.addons.filter((x) => x !== k) : [...i.addons, k])
  const onFiles = async (e) => {
    setUploading(true); setErr('')
    try { const urls = await Promise.all([...e.target.files].map(uploadImage)); setImages((p) => [...p, ...urls].slice(0, 10)) } catch { setErr('That upload did not work. You can send photos on WhatsApp after you submit.') }
    setUploading(false)
  }
  const Box = ({ children }) => <section className="sec top"><div className="wrap" style={{ maxWidth: 820 }}>{children}</div></section>

  if (!opts || !loaded) return <Box><p className="muted">Loading…</p></Box>
  if (opts.available === false) return <Box><p className="kicker">Quotes</p><h1 className="h2">Online quotes are coming soon</h1><p className="lead" style={{ marginTop: 20 }}>For now, please <Link to="/contact" className="link">contact the studio</Link> or start a <Link to="/custom-order" className="link">custom order</Link>.</p></Box>
  if (sent) return <Box><p className="kicker">Already sent</p><h1 className="h2">We have your request</h1><p className="lead" style={{ marginTop: 20 }}>The studio is preparing your quote and will be in touch. <Link to="/contact" className="link">Need anything?</Link></p></Box>
  if (done) return (
    <Box>
      <p className="kicker">Request sent</p>
      <h1 className="h2">Thank you, {c.name.split(' ')[0]}.</h1>
      <p className="lead" style={{ margin: '16px 0 0' }}>We’ll review your details and send your quote by {c.phone ? 'WhatsApp or ' : ''}email, usually within a day or two.</p>
      <EstimateCard est={done.estimate} opts={opts} />
      <div className="row" style={{ marginTop: 40, gap: 12 }}>{!user && <Link className="btn solid" to="/register" state={{ from: '/dashboard' }}>Create an account to track it</Link>}<Link className="btn" to="/">Back to home</Link></div>
    </Box>
  )

  const canPiece = i.silhouette && i.occasion
  const panels = [
    <div style={{ display: 'grid', gap: 32 }}>
      <Pills label="Occasion" items={opts.occasions} value={i.occasion} onChange={set('occasion')} />
      <Pills label="Silhouette" items={opts.silhouettes} value={i.silhouette} onChange={set('silhouette')} />
      <Pills label="Fabric" items={opts.fabrics} value={i.fabric} onChange={set('fabric')} />
      <Pills label="Sleeves" items={opts.sleeves} value={i.sleeve} onChange={set('sleeve')} />
      {opts.addons.length > 0 && <div><p className="kicker" style={{ marginBottom: 12 }}>Extras</p><div className="row" style={{ gap: 10 }}>{opts.addons.map((a) => <button type="button" key={a.key} className={`pill ${i.addons.includes(a.key) ? 'on' : ''}`} onClick={() => toggleAddon(a.key)}>{a.label}</button>)}</div></div>}
      <label className="field" style={{ maxWidth: 200 }}><span>How many pieces?</span><input type="number" min="1" max="6" value={i.pieces} onChange={(e) => set('pieces')(Math.min(6, Math.max(1, Number(e.target.value) || 1)))} /></label>
      <EstimateCard est={est} opts={opts} />
    </div>,
    <div style={{ display: 'grid', gap: 28 }}>
      <p className="muted" style={{ margin: 0 }}>Tell us when you need it and we’ll plan fittings and delivery backwards from your date. Not sure yet? You can skip this.</p>
      <div className="row" style={{ gap: 32 }}>
        <label className="field"><span>Event date</span><input type="date" min={today()} value={i.event_date} onChange={(e) => set('event_date')(e.target.value)} /></label>
        <label className="field"><span>What is it? (optional)</span><input value={i.event_name} maxLength={80} placeholder="My wedding, a graduation…" onChange={(e) => set('event_name')(e.target.value)} /></label>
      </div>
      <EstimateCard est={est} opts={opts} />
    </div>,
    <div style={{ display: 'grid', gap: 28 }}>
      <p className="muted" style={{ margin: 0 }}>So we can send your quote, and so you can finish later if you need to. We’ll only use this for your request.</p>
      <label className="field"><span>Your name</span><input value={c.name} maxLength={80} autoComplete="name" onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
      <div className="row" style={{ gap: 32 }}>
        <label className="field"><span>Phone / WhatsApp</span><input inputMode="tel" autoComplete="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></label>
        <label className="field"><span>Email</span><input type="email" autoComplete="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} /></label>
      </div>
    </div>,
    <>
      <label className="drop" onClick={(e) => { if (!user) { e.preventDefault(); setErr('Please sign in to attach photos, or send them to us on WhatsApp after you submit.') } }}>
        <span className="h3">{uploading ? 'Uploading…' : 'Add inspiration photos (optional)'}</span>
        <span className="muted">{user ? 'Dresses, colours, details you love.' : 'Sign in to attach photos, or send them on WhatsApp afterwards.'}</span>
        {user && <input type="file" accept="image/*" multiple hidden onChange={onFiles} />}
      </label>
      <div className="thumbs">{images.map((u) => <img key={u} src={u} alt="" />)}</div>
      <label className="field" style={{ marginTop: 32 }}><span>Anything else we should know?</span><textarea rows={4} maxLength={1500} value={i.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="The look you have in mind, colours, a budget…" /></label>
    </>,
    <div className="panel">
      {[['Occasion', i.occasion], ['Silhouette', i.silhouette], ['Fabric', i.fabric || 'Not sure yet'], ['Sleeves', i.sleeve || 'Not sure yet'], ['Extras', i.addons.map((k) => opts.addons.find((a) => a.key === k)?.label).filter(Boolean).join(', ') || 'None'], ['Pieces', i.pieces], ['Event', i.event_date ? `${fmtDate(i.event_date)}${i.event_name ? ` · ${i.event_name}` : ''}` : 'Not given'], ['Photos', `${images.length}`], ['Contact', [c.name, c.phone || c.email].filter(Boolean).join(' · ')]].map(([k, v]) => <div key={k} className="kv"><span>{k}</span><b>{v}</b></div>)}
      <EstimateCard est={est} opts={opts} />
      <p className="muted" style={{ marginTop: 20, fontSize: 14 }}>Sending this is a request, not a payment. We’ll confirm your price and next steps.</p>
    </div>,
  ]
  const okToContinue = step === 0 ? canPiece : step === 2 ? c.name.trim().length >= 2 && (c.phone.replace(/\D/g, '').length >= 7 || /@/.test(c.email)) : true

  return (
    <section className="sec top">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <p className="kicker">Bespoke</p>
        <Split as="h1" className="display" text="Get a *quote*" />
        <div className="steps" style={{ marginTop: 48 }}>{STEPS.map((s, k) => <div key={s} className={k <= step ? 'on' : ''}>{k + 1}. {s}</div>)}</div>
        <div key={step}>{panels[step]}</div>
        {err && <p className="err" style={{ marginTop: 24 }}>{err}</p>}
        <div className="row" style={{ marginTop: 48, justifyContent: 'space-between' }}>
          <button className="btn" style={{ visibility: step ? 'visible' : 'hidden' }} onClick={() => { setStep(step - 1); setErr('') }}>Back</button>
          {step < 4 ? <button className="btn solid" disabled={!okToContinue || busy} onClick={next}>{busy ? 'Saving…' : step === 1 && !i.event_date ? 'Skip' : 'Continue'}</button>
            : <button className="btn solid" disabled={busy} onClick={() => save(4, true)}>{busy ? 'Sending…' : 'Send my request'}</button>}
        </div>
        <p className="muted" style={{ marginTop: 28, fontSize: 13 }}>Prefer to talk? <Link to="/contact" className="link">Contact the studio</Link> · Want to share measurements now? <Link to="/custom-order" className="link">Start a full custom order</Link></p>
      </div>
    </section>
  )
}
