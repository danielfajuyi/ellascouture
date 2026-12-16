import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Split from '../components/Split'
import { useAuth } from '../context/AuthContext'
import { api, uploadImage } from '../lib/api'
import { FABRICS, SILHOUETTES, SLEEVES, MEASURE_FIELDS } from '../lib/constants'
import { getSource } from '../lib/attribution'

const STEPS = ['Inspiration', 'Design', 'Measurements', 'Review']

function Pills({ items, value, onChange }) {
  return <div className="row" style={{ gap: 10 }}>{items.map((i) => <button type="button" key={i} className={`pill ${i === value ? 'on' : ''}`} onClick={() => onChange(i)}>{i}</button>)}</div>
}

export default function CustomOrder() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const [f, setF] = useState({ fabric: 'Lace', silhouette: 'Mermaid', sleeve: 'Long', occasion: '', needed_by: '', notes: '' })
  const [m, setM] = useState({})
  const [saved, setSaved] = useState([])
  const [saveM, setSaveM] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v && v.target ? v.target.value : v }))

  useEffect(() => { if (user) api('/measurements').then(setSaved).catch(() => {}) }, [user])

  async function onFiles(e) {
    if (!user) return nav('/login', { state: { from: '/custom-order' } })
    setUploading(true); setErr('')
    try { const urls = await Promise.all([...e.target.files].map(uploadImage)); setImages((p) => [...p, ...urls]) }
    catch { setErr('Upload failed. Check your Cloudinary settings.') }
    setUploading(false)
  }

  async function submit() {
    if (!user) return nav('/login', { state: { from: '/custom-order' } })
    setBusy(true); setErr('')
    try {
      await api('/orders', { method: 'POST', body: {
        source: getSource(), type: 'custom', product_id: params.get('product') || null, inspiration_urls: images, measurements: m,
        due_date: f.needed_by || null,
        details: { fabric: f.fabric, silhouette: f.silhouette, sleeve: f.sleeve, occasion: f.occasion, notes: f.notes },
      } })
      if (saveM && Object.keys(m).length) await api('/measurements', { method: 'POST', body: { name: `Measurements ${new Date().toLocaleDateString()}`, values: m } })
      nav('/dashboard')
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }

  const panels = [
    <>
      <label className="drop" data-cursor="Upload">
        <span className="h3">{uploading ? 'Uploading…' : 'Add inspiration images'}</span>
        <span className="muted">Design ideas and reference photos. JPG or PNG.</span>
        <input type="file" accept="image/*" multiple hidden onChange={onFiles} />
      </label>
      <div className="thumbs">{images.map((u) => <img key={u} src={u} alt="" />)}</div>
      <label className="field" style={{ marginTop: 40 }}><span>Notes</span><textarea value={f.notes} onChange={set('notes')} placeholder="Tell us about the look you have in mind" /></label>
    </>,
    <div style={{ display: 'grid', gap: 36 }}>
      <div><p className="kicker" style={{ marginBottom: 14 }}>Fabric</p><Pills items={FABRICS} value={f.fabric} onChange={set('fabric')} /></div>
      <div><p className="kicker" style={{ marginBottom: 14 }}>Silhouette</p><Pills items={SILHOUETTES} value={f.silhouette} onChange={set('silhouette')} /></div>
      <div><p className="kicker" style={{ marginBottom: 14 }}>Sleeve cut</p><Pills items={SLEEVES} value={f.sleeve} onChange={set('sleeve')} /></div>
      <div className="row" style={{ gap: 32 }}>
        <label className="field"><span>Occasion</span><input value={f.occasion} onChange={set('occasion')} /></label>
        <label className="field"><span>Needed by</span><input type="date" value={f.needed_by} onChange={set('needed_by')} /></label>
      </div>
    </div>,
    <div style={{ display: 'grid', gap: 32 }}>
      {saved.length > 0 && (
        <label className="field"><span>Use a saved profile</span>
          <select onChange={(e) => { const s = saved.find((x) => x.id === e.target.value); if (s) setM(s.values) }} defaultValue="">
            <option value="" disabled>Choose…</option>{saved.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <div className="row" style={{ gap: 32 }}>
        {MEASURE_FIELDS.map((k) => <label className="field" key={k} style={{ flex: '1 1 160px' }}><span>{k} (cm)</span><input inputMode="decimal" value={m[k] || ''} onChange={(e) => setM({ ...m, [k]: e.target.value })} /></label>)}
      </div>
      <label className="row" style={{ gap: 12 }}><input type="checkbox" checked={saveM} onChange={(e) => setSaveM(e.target.checked)} /> Save these to my profile</label>
    </div>,
    <div className="panel">
      {[['Images', `${images.length} uploaded`], ['Fabric', f.fabric], ['Silhouette', f.silhouette], ['Sleeve', f.sleeve], ['Occasion', f.occasion || '—'], ['Needed by', f.needed_by || '—'], ['Measurements', `${Object.values(m).filter(Boolean).length} of ${MEASURE_FIELDS.length} entered`]].map(([k, v]) => <div className="kv" key={k}><span>{k}</span><span>{v}</span></div>)}
      <p className="muted" style={{ marginTop: 24, fontSize: 14 }}>Submitting sends a request, not a payment. We’ll review it and contact you to confirm price and next steps.</p>
    </div>,
  ]

  return (
    <section className="sec top">
      <div className="wrap" style={{ maxWidth: 960 }}>
        <p className="kicker">Bespoke</p>
        <Split as="h1" className="display" text="Your *custom* piece" />
        <div className="steps" style={{ marginTop: 64 }}>{STEPS.map((s, i) => <div key={s} className={i <= step ? 'on' : ''}>{i + 1}. {s}</div>)}</div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.45 }}>
            {panels[step]}
          </motion.div>
        </AnimatePresence>
        {err && <p className="err" style={{ marginTop: 24 }}>{err}</p>}
        <div className="row" style={{ marginTop: 56, justifyContent: 'space-between' }}>
          <button className="btn" style={{ visibility: step ? 'visible' : 'hidden' }} onClick={() => setStep(step - 1)}>Back</button>
          {step < 3 ? <button className="btn solid" onClick={() => setStep(step + 1)}>Continue</button>
            : <button className="btn solid" disabled={busy || uploading} onClick={submit}>{busy ? 'Sending…' : 'Submit request'}</button>}
        </div>
      </div>
    </section>
  )
}
