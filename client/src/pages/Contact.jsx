import { useState } from 'react'
import Split from '../components/Split'
import Media from '../components/Media'
import Magnetic from '../components/Magnetic'
import { api } from '../lib/api'
import { useConfig } from '../context/ConfigContext'
import { getSource } from '../lib/attribution'

const SUBJECTS = ['Custom order enquiry', 'Ready-to-wear', 'Book a consultation', 'Gift cards', 'Something else']

export default function Contact() {
  const { business: b } = useConfig()
  const wa = String(b.whatsapp || '').replace(/\D/g, '')
  const [f, setF] = useState({ name: '', email: '', phone: '', subject: SUBJECTS[0], message: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function send(e) {
    e.preventDefault(); setBusy(true); setErr('')
    try { await api('/contact', { method: 'POST', body: { ...f, source: getSource() } }); setDone(true) } catch (x) { setErr(x.message) }
    setBusy(false)
  }

  return (
    <>
      <section className="sec top">
        <div className="wrap">
          <p className="kicker">Get in touch</p>
          <Split as="h1" className="display" text="Let’s *talk*" />
          <div className="split" style={{ marginTop: 80 }}>
            <div style={{ display: 'grid', gap: 36 }}>
              {[['Studio', b.address || 'Abuja, Nigeria'], ['Phone', b.phone || 'Coming soon'], ['Email', b.email || 'Coming soon'], ['Hours', b.hours || 'By appointment']].map(([k, v]) => (
                <div key={k} className="kv" style={{ display: 'block' }}><p className="kicker">{k}</p><p className="h3" style={{ marginTop: 8 }}>{v}</p></div>
              ))}
              {wa && <div className="row"><Magnetic><a className="btn solid" href={`https://wa.me/${wa}`}>Chat on WhatsApp</a></Magnetic></div>}
            </div>
            {done ? (
              <div className="panel"><p className="h3">Message sent</p><p className="muted" style={{ marginTop: 12 }}>Thank you. We’ll reply as soon as we can.</p></div>
            ) : (
              <form onSubmit={send} style={{ display: 'grid', gap: 32 }}>
                <div className="row" style={{ gap: 32 }}>
                  <label className="field"><span>Name</span><input value={f.name} onChange={set('name')} required /></label>
                  <label className="field"><span>Phone / WhatsApp</span><input value={f.phone} onChange={set('phone')} /></label>
                </div>
                <label className="field"><span>Email</span><input type="email" value={f.email} onChange={set('email')} /></label>
                <label className="field"><span>Subject</span><select value={f.subject} onChange={set('subject')}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label className="field"><span>Message</span><textarea value={f.message} onChange={set('message')} required /></label>
                {err && <p className="err">{err}</p>}
                <div><button className="btn solid" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button></div>
              </form>
            )}
          </div>
        </div>
      </section>
      <section style={{ paddingBottom: 'clamp(80px,12vw,180px)' }}><div className="wrap"><Media ratio="21/9" label="Map: studio location" parallax={false} /></div></section>
    </>
  )
}
