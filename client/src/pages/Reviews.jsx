import { useEffect, useState } from 'react'
import Reveal from '../components/Reveal'
import Split from '../components/Split'
import Stars from '../components/Stars'

export default function Reviews() {
  const [d, setD] = useState(null)
  useEffect(() => { document.title = 'Client reviews · Ella’s Couture'; fetch(`${import.meta.env.VITE_API_URL || ''}/api/reviews`).then((r) => r.json()).then(setD).catch(() => setD({ stats: { avg: 0, count: 0 }, reviews: [] })) }, [])
  return (
    <section className="sec" style={{ paddingTop: 160 }}>
      <div className="wrap">
        <p className="kicker">Client reviews</p>
        <Split as="h1" className="display" text="Kind *words*" />
        {d && d.stats.count > 0 && <div className="row" style={{ marginTop: 28, alignItems: 'center', gap: 16 }}><span style={{ font: 'italic 400 56px var(--serif)', color: 'var(--gold-active)' }}>{d.stats.avg.toFixed(1)}</span><div><Stars value={Math.round(d.stats.avg)} size={22} /><div className="muted" style={{ fontSize: 13, marginTop: 4 }}>from {d.stats.count} verified client{d.stats.count === 1 ? '' : 's'}</div></div></div>}
        {!d ? null : d.reviews.length === 0 ? <p className="lead" style={{ marginTop: 48 }}>Reviews from our clients will appear here soon.</p> : (
          <div style={{ columnWidth: 320, columnGap: 24, marginTop: 56 }}>
            {d.reviews.map((r, i) => (
              <Reveal key={r.id} delay={(i % 6) * 0.05}>
                <figure style={{ margin: '0 0 24px', padding: 30, border: '1px solid var(--line)', borderRadius: 24, breakInside: 'avoid', background: 'var(--surface)' }}>
                  <Stars value={r.rating} size={16} />
                  {r.body && <blockquote style={{ margin: '16px 0 20px', font: 'italic 400 19px/1.5 var(--serif)' }}>“{r.body}”</blockquote>}
                  <figcaption style={{ font: '700 12px var(--sans)', letterSpacing: '.18em', textTransform: 'uppercase', opacity: 0.7 }}>{r.name}</figcaption>
                  {r.reply && <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px dashed var(--line2)', fontSize: 14, lineHeight: 1.55 }}><b style={{ font: '700 11px var(--sans)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--gold-active)' }}>From the studio</b><p style={{ margin: '6px 0 0', opacity: 0.85 }}>{r.reply}</p></div>}
                </figure>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
