import { Link } from 'react-router-dom'
import Split from '../components/Split'
import ScrollWords from '../components/ScrollWords'
import Media from '../components/Media'
import { useConfig } from '../context/ConfigContext'
import Reveal from '../components/Reveal'
import { STAGES } from '../lib/constants'

const VALUES = [
  ['01', 'Made to measure', 'Every custom piece is cut from your own measurements.'],
  ['02', 'Hand-finished', 'Pattern drafting, sewing and finishing by skilled artisans.'],
  ['03', 'Personal fittings', 'Fitting sessions along the way, so the final piece is exactly right.'],
]

export default function About() {
  const { site } = useConfig()
  return (
    <>
      <section className="sec top">
        <div className="wrap">
          <p className="kicker">About us</p>
          <Split as="h1" className="display" text="Simply adorable, by *design*." />
        </div>
      </section>
      <section><div className="wrap"><Media ratio="21/10" label="The studio" src={site.about_image} /></div></section>
      <section className="sec">
        <div className="wrap"><ScrollWords className="statement" text={site.story || 'Every piece begins with a conversation and ends with a fitting that feels like it was always yours. Add your studio story in Admin → Settings → Website.'} /></div>
      </section>
      <section className="sec light">
        <div className="wrap">
          <p className="kicker">What we stand for</p>
          <Split as="h2" className="h2" text="Crafted around *you*" />
          <div className="grid" style={{ marginTop: 72 }}>
            {VALUES.map(([n, t, d], i) => (
              <Reveal key={n} delay={i * 0.1}>
                <div style={{ borderTop: '1px solid rgba(11,10,9,.3)', paddingTop: 24 }}>
                  <p style={{ font: "italic 400 24px var(--serif)", color: '#8a6c3f' }}>{n}</p>
                  <h3 className="h3" style={{ margin: '12px 0' }}>{t}</h3><p className="muted">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          <p className="kicker">Our process</p>
          <Split as="h2" className="h2" text="Seven stages, every one *tracked*" />
          <div style={{ marginTop: 72 }}>
            {STAGES.map((s, i) => (
              <Reveal key={s} y={20}><div className="proc" style={{ gridTemplateColumns: '90px 1fr' }}><span className="n">{String(i + 1).padStart(2, '0')}</span><h3 className="h3">{s}</h3></div></Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className="sec light" style={{ textAlign: 'center' }}>
        <div className="wrap">
          <Split as="h2" className="display" text="Come and *see* us." />
          <div className="row" style={{ justifyContent: 'center', marginTop: 48 }}>
            <Link className="btn solid" to="/booking">Book a consultation</Link><Link className="btn" to="/contact">Contact</Link>
          </div>
        </div>
      </section>
    </>
  )
}
