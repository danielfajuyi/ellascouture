import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Stars from '../components/Stars'
import { api } from '../lib/api'

const RATING_WORDS = ['', 'We’re sorry to hear that', 'Not quite right', 'Good', 'Really good', 'Wonderful']
// The private link in a follow-up message opens here. No account needed.
export default function Review() {
  const { token } = useParams()
  const [info, setInfo] = useState(null), [err, setErr] = useState(''), [rating, setRating] = useState(0), [body, setBody] = useState(''), [name, setName] = useState(''), [consent, setConsent] = useState(true), [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  useEffect(() => { document.title = 'Share your experience · Ella’s Couture'; api(`/review/${token}`).then((d) => { setInfo(d); setName(d.display_name || '') }).catch((e) => setErr(e.message)) }, [token])
  const submit = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await api(`/review/${token}`, { method: 'POST', body: { rating, body, display_name: name, consent } }); setDone(true) } catch (er) { setErr(er.message) } setBusy(false) }
  const Box = ({ children }) => <section className="sec" style={{ paddingTop: 150, minHeight: '80vh' }}><div className="wrap" style={{ maxWidth: 640 }}>{children}</div></section>

  if (err && !info) return <Box><p className="kicker">Reviews</p><h1 className="h2">This link isn’t valid</h1><p className="lead" style={{ marginTop: 20 }}>Please use the link from your message, or <Link to="/contact" style={{ textDecoration: 'underline' }}>contact the studio</Link>.</p></Box>
  if (!info) return <Box><p className="muted">Loading…</p></Box>
  if (info.reviewed || done) return <Box><p className="kicker">Thank you</p><h1 className="h2">{done ? 'We’re so grateful' : 'You’ve already shared your thoughts'}</h1><div style={{ margin: '24px 0' }}><Stars value={done ? rating : info.rating} size={30} /></div><p className="lead">{done ? 'Your words mean a great deal to a small studio. We’ll read every one.' : 'Thank you for choosing Ella’s Couture.'}</p><div style={{ marginTop: 36 }}><Link className="btn" to="/">Back to the studio</Link></div></Box>
  if (!info.eligible) return <Box><p className="kicker">Reviews</p><h1 className="h2">Almost time, {info.name}</h1><p className="lead" style={{ marginTop: 20 }}>You can review your {info.piece} once it has been delivered.</p></Box>
  return (
    <Box>
      <p className="kicker">Your experience</p>
      <h1 className="h2" style={{ marginBottom: 12 }}>How was your {info.piece}, {info.name}?</h1>
      <p className="muted" style={{ marginBottom: 32 }}>It takes about a minute, and it helps other brides and clients find us.</p>
      <form onSubmit={submit} className="stack" style={{ display: 'grid', gap: 26 }}>
        <div><Stars value={rating} onChange={setRating} size={44} label="Your rating" /><div style={{ marginTop: 10, minHeight: 24, color: 'var(--gold-active)', fontStyle: 'italic' }}>{RATING_WORDS[rating]}</div></div>
        <label className="field"><span>{rating && rating <= 3 ? 'What could we have done better?' : 'Tell us about it (optional)'}</span><textarea rows={5} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} required={rating > 0 && rating <= 3} /></label>
        <label className="field"><span>How should we show your name?</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5, cursor: 'pointer' }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, accentColor: 'var(--gold)' }} /><span>You may share my review on the Ella’s Couture website. (Untick to keep it private. We’ll still read it.)</span></label>
        {err && <p style={{ color: '#c0503a' }}>{err}</p>}
        <div><button className="btn solid" disabled={!rating || busy}>{busy ? 'Sending…' : 'Share my review'}</button></div>
      </form>
    </Box>
  )
}
