import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'

// The customer's private measuring page: no account needed. Each box explains how to take that measurement.
export default function Measure() {
  const { token } = useParams()
  const [d, setD] = useState(null), [err, setErr] = useState(''), [unit, setUnit] = useState('in'), [v, setV] = useState({}), [note, setNote] = useState('')
  const [busy, setBusy] = useState(false), [fieldErr, setFieldErr] = useState({}), [done, setDone] = useState(null), [open, setOpen] = useState(null)
  useEffect(() => { document.title = 'Your measurements · Ella’s Couture'; api(`/measure/${token}`).then((r) => { setD(r); setUnit(r.unit || 'in') }).catch((e) => setErr(e.message)) }, [token])
  const groups = useMemo(() => { const g = {}; for (const f of d?.fields || []) (g[f.group] ||= []).push(f); return Object.entries(g) }, [d])
  const filled = Object.values(v).filter((x) => String(x).trim()).length
  const needed = (d?.core || []).filter((k) => !String(v[k] || '').trim())
  const submit = async () => {
    setBusy(true); setErr(''); setFieldErr({})
    try { setDone(await api(`/measure/${token}`, { method: 'POST', body: { values: v, unit, note } })) }
    catch (e) { setErr(e.message); const m = {}; for (const x of e.data?.errors || []) if (x.key) m[x.key] = x.error; setFieldErr(m) }
    setBusy(false)
  }
  const Shell = ({ children }) => <section className="sec top"><div className="wrap" style={{ maxWidth: 760 }}>{children}</div></section>
  if (err && !d) return <Shell><p className="kicker">Measurements</p><h1 className="h2">This link isn’t working</h1><p className="lead" style={{ marginTop: 16 }}>{err}</p></Shell>
  if (!d) return <Shell><p className="muted">Loading…</p></Shell>
  if (d.status === 'submitted' || done) return <Shell><p className="kicker">Thank you</p><h1 className="h2">We have your measurements{d.name && d.name !== 'there' ? `, ${d.name}` : ''}.</h1><p className="lead" style={{ marginTop: 16 }}>{d.studio} will check them with you at your fitting, so don’t worry about getting every one perfect.</p>{done?.warnings > 0 && <p className="muted" style={{ marginTop: 12 }}>A couple of numbers look unusual, so we’ll double-check those together.</p>}<div className="row" style={{ marginTop: 32 }}><Link className="btn" to="/">Back to the website</Link></div></Shell>
  if (d.status !== 'pending') return <Shell><p className="kicker">Measurements</p><h1 className="h2">This link has expired</h1><p className="lead" style={{ marginTop: 16 }}>Please ask {d.studio} to send you a new one.</p></Shell>
  return (
    <Shell>
      <p className="kicker">{d.studio}</p>
      <h1 className="display" style={{ fontSize: 'clamp(38px,7vw,64px)' }}>Hello{d.name && d.name !== 'there' ? `, ${d.name}` : ''}</h1>
      <p className="lead" style={{ margin: '16px 0 0' }}>Let’s get your measurements. It takes about 10 minutes.</p>
      {d.note && <div className="panel" style={{ marginTop: 24 }}><p className="kicker" style={{ marginBottom: 6 }}>A note from the studio</p><p style={{ margin: 0 }}>{d.note}</p></div>}
      <div className="panel" style={{ marginTop: 24 }}>
        <p className="kicker" style={{ marginBottom: 10 }}>Before you start</p>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9 }}><li>Use a soft tape measure (a piece of string and a ruler works too).</li><li>Wear light, close-fitting clothes and stand relaxed.</li><li>Ask someone to help for the back and length measurements.</li><li>Keep the tape snug, not tight. Round to the nearest half.</li></ul>
      </div>
      <div className="row" style={{ marginTop: 32, alignItems: 'center', gap: 12 }}><span className="kicker" style={{ margin: 0 }}>Measuring in</span>{['in', 'cm'].map((u) => <button key={u} type="button" className={`pill ${unit === u ? 'on' : ''}`} onClick={() => setUnit(u)}>{u === 'in' ? 'Inches' : 'Centimetres'}</button>)}</div>
      {groups.map(([g, fields]) => (
        <div key={g} style={{ marginTop: 40 }}>
          <p className="kicker" style={{ marginBottom: 16 }}>{g}</p>
          <div style={{ display: 'grid', gap: 22 }}>
            {fields.map((f) => (
              <div key={f.key}>
                <label className="field" style={{ margin: 0 }}>
                  <span>{f.label}{d.core.includes(f.key) ? ' *' : ''} <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>({unit})</span></span>
                  <input inputMode="decimal" value={v[f.key] || ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} aria-invalid={Boolean(fieldErr[f.key])} aria-describedby={`g-${f.key}`} />
                </label>
                <p id={`g-${f.key}`} className="muted" style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.5 }}>{f.guide}</p>
                {fieldErr[f.key] && <p className="err" style={{ margin: '6px 0 0' }}>{fieldErr[f.key]}</p>}
              </div>
            ))}
          </div>
        </div>
      ))}
      <label className="field" style={{ marginTop: 40 }}><span>Anything we should know? (optional)</span><textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Recent weight change, pregnancy, preferred fit…" /></label>
      {err && <p className="err" style={{ marginTop: 20 }}>{err}</p>}
      <div className="row" style={{ marginTop: 32, justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <span className="muted" style={{ fontSize: 14 }}>{filled} filled{needed.length ? ` · still needed: ${needed.join(', ')}` : ' · all the essentials are in'}</span>
        <button className="btn solid" disabled={busy || needed.length > 0} onClick={submit}>{busy ? 'Saving…' : 'Send my measurements'}</button>
      </div>
    </Shell>
  )
}
