import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from './Reveal'
import Split from './Split'
import Stars from './Stars'

// "Kind words" on the home page. Shows nothing until at least one review has been approved.
export default function ReviewsStrip() {
  const [d, setD] = useState(null)
  useEffect(() => { fetch(`${import.meta.env.VITE_API_URL || ''}/api/reviews`).then((r) => r.json()).then(setD).catch(() => {}) }, [])
  if (!d || !d.reviews?.length) return null
  const top = d.reviews.filter((r) => r.body).slice(0, 3)
  return (
    <section className="sec">
      <div className="wrap">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'end', marginBottom: 56 }}>
          <div><p className="kicker">Kind words</p><Split as="h2" className="h2" text="Loved by our *clients*" /></div>
          <div style={{ textAlign: 'right' }}><div style={{ font: 'italic 400 44px var(--serif)', color: 'var(--gold-active)' }}>{d.stats.avg.toFixed(1)}</div><Stars value={Math.round(d.stats.avg)} size={18} /><div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{d.stats.count} review{d.stats.count === 1 ? '' : 's'}</div></div>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 24 }}>
          {top.map((r, i) => (
            <Reveal key={r.id} delay={i * 0.08}>
              <figure style={{ margin: 0, padding: 32, border: '1px solid var(--line)', borderRadius: 24, height: '100%', background: 'var(--surface)' }}>
                <Stars value={r.rating} size={16} />
                <blockquote style={{ margin: '18px 0 22px', font: 'italic 400 21px/1.45 var(--serif)' }}>“{r.body.length > 220 ? `${r.body.slice(0, 220)}…` : r.body}”</blockquote>
                <figcaption style={{ font: '700 12px var(--sans)', letterSpacing: '.18em', textTransform: 'uppercase', opacity: 0.7 }}>{r.name}</figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
        <div style={{ marginTop: 44 }}><Link className="btn" to="/reviews">Read all reviews</Link></div>
      </div>
    </section>
  )
}
