import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion'
import Split from '../components/Split'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'

const AMOUNTS = [25000, 50000, 100000, 200000] // NGN. Placeholders: set the values she wants to offer.

function Tilt({ children }) {
  const ref = useRef(null)
  const rx = useMotionValue(0), ry = useMotionValue(0)
  const sx = useSpring(rx, { stiffness: 150, damping: 15 }), sy = useSpring(ry, { stiffness: 150, damping: 15 })
  const move = (e) => {
    const r = ref.current.getBoundingClientRect()
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 14)
    rx.set(-((e.clientY - r.top) / r.height - 0.5) * 14)
  }
  return <motion.div ref={ref} onMouseMove={move} onMouseLeave={() => { rx.set(0); ry.set(0) }} style={{ rotateX: sx, rotateY: sy, transformPerspective: 900 }}>{children}</motion.div>
}

export default function GiftCards() {
  const { user } = useAuth()
  const nav = useNavigate()
  const { format } = useCurrency()
  const [amount, setAmount] = useState(50000)
  const [f, setF] = useState({ recipient_name: '', recipient_contact: '', sender_name: '', send_on: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [code, setCode] = useState('')
  const [bal, setBal] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function buy() {
    if (!user) return nav('/login', { state: { from: '/gift-cards' } })
    setBusy(true); setErr('')
    try {
      const card = await api('/gift-cards', { method: 'POST', body: { amount_ngn: amount, ...f, send_on: f.send_on || null } })
      const pay = await api('/payments/initialize', { method: 'POST', body: { gift_card_id: card.id } })
      window.location.href = pay.authorization_url // Paystack checkout
      return
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  async function check() {
    setBal(null); setErr('')
    try { setBal((await api('/gift-cards/check', { method: 'POST', body: { code } })).balance_ngn) } catch (e) { setErr(e.message) }
  }

  return (
    <>
      <section className="sec top">
        <div className="wrap">
          <p className="kicker">Digital gift cards</p>
          <Split as="h1" className="display" text="Give the gift of *couture*" />
          <div className="split" style={{ marginTop: 80 }}>
            <div style={{ position: 'sticky', top: 110 }}>
              <Tilt>
                <div className="gcard">
                  <div><p style={{ font: "italic 400 clamp(26px,3vw,38px) var(--serif)" }}>Ella’s Couture</p><p className="kicker" style={{ marginTop: 6 }}>...simply adorable</p></div>
                  <div><p className="kicker">Gift card</p><p style={{ font: "400 clamp(36px,5vw,64px) var(--serif)" }}>{format(amount)}</p></div>
                </div>
              </Tilt>
              <p className="muted" style={{ marginTop: 24, maxWidth: 480 }}>Redeemable on bespoke styling or any ready-to-wear piece.</p>
            </div>
            <div style={{ display: 'grid', gap: 36 }}>
              <AnimatePresence mode="wait">
                {done ? (
                  <motion.div key="ok" className="panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                    <p className="h3">Request received</p>
                    <p className="muted" style={{ marginTop: 12 }}>Your gift card will be sent to the recipient once it is activated. We’ll be in touch about payment.</p>
                  </motion.div>
                ) : (
                  <motion.div key="form" style={{ display: 'grid', gap: 36 }}>
                    <div><p className="kicker" style={{ marginBottom: 14 }}>Amount</p>
                      <div className="row" style={{ gap: 10 }}>
                        {AMOUNTS.map((a) => <button key={a} className={`pill ${a === amount ? 'on' : ''}`} onClick={() => setAmount(a)}>{format(a)}</button>)}
                        <input aria-label="Other amount (NGN)" type="number" min="0" placeholder="Other (NGN)" onChange={(e) => setAmount(Number(e.target.value) || 0)} style={{ width: 160 }} />
                      </div>
                    </div>
                    <div className="row" style={{ gap: 32 }}>
                      <label className="field"><span>Recipient name</span><input value={f.recipient_name} onChange={set('recipient_name')} /></label>
                      <label className="field"><span>Recipient email or WhatsApp</span><input value={f.recipient_contact} onChange={set('recipient_contact')} /></label>
                      <label className="field"><span>Your name</span><input value={f.sender_name} onChange={set('sender_name')} /></label>
                      <label className="field"><span>Send on</span><input type="date" value={f.send_on} onChange={set('send_on')} /></label>
                    </div>
                    <label className="field"><span>Message</span><textarea value={f.message} onChange={set('message')} placeholder="Add a personal note" /></label>
                    {err && <p className="err">{err}</p>}
                    <div><button className="btn solid" disabled={busy || !amount} onClick={buy}>{busy ? 'Sending…' : 'Buy gift card'}</button></div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>
      <section className="sec light" style={{ textAlign: 'center' }}>
        <div className="wrap" style={{ maxWidth: 720 }}>
          <p className="kicker">Have a gift card?</p>
          <h2 className="h2" style={{ margin: '16px 0 40px' }}>Check your balance</h2>
          <div className="row" style={{ justifyContent: 'center', gap: 24 }}>
            <label className="field" style={{ maxWidth: 340 }}><span>Code</span><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ELLA-XXXXXX-XXXXXX" /></label>
            <button className="btn solid" onClick={check}>Check</button>
          </div>
          {bal !== null && <p className="h3" style={{ marginTop: 32 }}>Balance: {format(bal)}</p>}
          {err && !done && <p className="err" style={{ marginTop: 16 }}>{err}</p>}
        </div>
      </section>
    </>
  )
}
