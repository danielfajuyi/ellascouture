import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import Media from '../components/Media'
import Magnetic from '../components/Magnetic'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'

export default function Product() {
  const { slug } = useParams()
  const nav = useNavigate()
  const { user } = useAuth()
  const { format } = useCurrency()
  const [p, setP] = useState(null)
  const [err, setErr] = useState('')
  const [mode, setMode] = useState('rtw')
  const [size, setSize] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { api(`/products/${slug}`).then(setP).catch((e) => setErr(e.message)) }, [slug])
  if (err) return <section className="sec top"><div className="wrap"><p className="h3">{err}</p><Link className="btn" to="/shop" style={{ marginTop: 32 }}>Back to shop</Link></div></section>
  if (!p) return <section className="sec top"><div className="wrap muted">Loading…</div></section>

  async function orderNow() {
    if (!user) return nav('/login', { state: { from: `/shop/${slug}` } })
    if (!size) return setErr('Please choose a size.')
    setBusy(true); setErr('')
    try {
      const order = await api('/orders', { method: 'POST', body: { type: 'rtw', product_id: p.id, size } })
      const pay = await api('/payments/initialize', { method: 'POST', body: { order_id: order.id } })
      window.location.href = pay.authorization_url // Paystack checkout
      return
    } catch (e) { setErr(`${e.message} If an order was created, you can find it in your dashboard.`) }
    setBusy(false)
  }

  const imgs = p.images?.length ? p.images : [null, null]
  return (
    <section className="top" style={{ paddingBottom: 'clamp(80px,12vw,180px)' }}>
      <div className="wrap split" style={{ gap: 'clamp(32px,5vw,88px)' }}>
        <div style={{ flex: '1.4 1 480px', display: 'grid', gap: 16 }}>
          {imgs.map((src, i) => <Media key={i} src={src} alt={p.name} ratio="3/4" tone={i} label={`${p.name} · view ${i + 1}`} />)}
        </div>
        <div style={{ flex: '1 1 340px', position: 'sticky', top: 110, display: 'grid', gap: 28 }}>
          <div>
            <p className="kicker">{p.category}</p>
            <h1 className="h2" style={{ margin: '16px 0' }}>{p.name}</h1>
            <p style={{ font: "400 28px var(--serif)" }}>{format(p.price_ngn)}</p>
          </div>
          <p className="lead">{p.description}</p>

          {p.custom_fit && (
            <div className="row" style={{ gap: 0, border: '1px solid var(--line)', borderRadius: 999, padding: 4, width: 'fit-content' }}>
              {[['rtw', 'Ready-to-wear'], ['custom', 'Custom fit']].map(([k, t]) => (
                <button key={k} className="tab" onClick={() => setMode(k)} style={{ padding: '12px 24px', opacity: 1, position: 'relative', color: mode === k ? 'var(--ink)' : 'inherit', zIndex: 1 }}>
                  {mode === k && <motion.i layoutId="mode-pill" style={{ position: 'absolute', inset: 0, background: 'var(--ivory)', borderRadius: 999, zIndex: -1 }} />}{t}
                </button>
              ))}
            </div>
          )}

          {mode === 'rtw' ? (
            <>
              <div>
                <p className="kicker" style={{ marginBottom: 14 }}>Size</p>
                <div className="row" style={{ gap: 8 }}>{p.sizes?.map((s) => <button key={s} className={`pill ${s === size ? 'on' : ''}`} onClick={() => setSize(s)}>{s}</button>)}</div>
              </div>
              <Magnetic><button className="btn solid" disabled={busy || !p.in_stock} onClick={orderNow}>{p.in_stock ? 'Order now' : 'Out of stock'}</button></Magnetic>
            </>
          ) : (
            <>
              <p className="muted">Made to your measurements, with your choice of fabric and details.</p>
              <Magnetic><Link className="btn solid" to={`/custom-order?product=${p.id}`}>Continue to custom order</Link></Magnetic>
            </>
          )}
          {err && <p className="err">{err}</p>}

          <div>
            <details><summary>Details</summary><div>[Fabric, lining, closure and care instructions]</div></details>
            <details><summary>Size guide</summary><div>[Add the studio’s size chart (cm)]</div></details>
            <details><summary>Delivery &amp; returns</summary><div>[Delivery times, destinations and returns policy]</div></details>
          </div>
        </div>
      </div>
    </section>
  )
}
