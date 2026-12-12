import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import Split from '../components/Split'
import ScrollWords from '../components/ScrollWords'
import Media from '../components/Media'
import Marquee from '../components/Marquee'
import Magnetic from '../components/Magnetic'
import Reveal from '../components/Reveal'
import ReviewsStrip from '../components/ReviewsStrip'
import ProductCard from '../components/ProductCard'
import { api } from '../lib/api'
import Icon from '../components/ui/Icon'
import { useConfig } from '../context/ConfigContext'
import { STAGES, STAGE_NOTE } from '../lib/constants'

const COLL = [['Bridal Couture', 'Gowns made entirely to measure'], ['Occasion Wear', 'Aso-ebi, galas and evening dresses'], ['Ready-to-Wear', 'In stock and ready to ship']]
const STEPS = [
  ['01', 'Share your vision', 'Upload inspiration images and reference photos.'],
  ['02', 'Choose the details', 'Pick fabric, silhouette and sleeve cut.'],
  ['03', 'Add your measurements', 'Enter new ones or use a saved profile.'],
  ['04', 'Follow every stage', 'Track progress and fitting updates from your dashboard.'],
]

function Collections() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref })
  const x = useTransform(scrollYProgress, [0, 1], ['0%', '-58%'])
  return (
    <section ref={ref} style={{ height: '320vh' }}>
      <div className="hsticky">
        <motion.div className="htrack" style={{ x }}>
          <div className="hhead">
            <p className="kicker">Collections</p>
            <h2 className="h2" style={{ marginTop: 20 }}>Three ways to wear <span className="word it">Ella’s</span></h2>
          </div>
          {COLL.map(([t, d], i) => (
            <Link to="/shop" className="hcard" key={t} data-cursor="Explore">
              <Media ratio="3/4.3" tone={i} label={t} parallax={false} />
              <h3 className="h3">{t}</h3>
              <p className="muted">{d}</p>
            </Link>
          ))}
        </motion.div>
      </div>
    </section>
  )
}

export default function Home() {
  const { site, business } = useConfig()
  const [products, setProducts] = useState([])
  useEffect(() => { api('/products').then((d) => setProducts(d.slice(0, 4))).catch(() => {}) }, [])

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <motion.p className="kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>Autumn / Winter · Abuja</motion.p>
            <Split as="h1" className="display hero-h" text="Dressed for the *moment* you’ve imagined." delay={0.1} />
            <motion.p className="lead" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.9 }}>
              Bridal couture, occasion wear and ready-to-wear, cut to your measurements and finished by hand.
            </motion.p>
            <motion.div className="row" style={{ marginTop: 40 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.9 }}>
              <Magnetic><Link className="btn solid" to="/custom-order">Order a custom fit</Link></Magnetic>
              <Link className="btn" to="/quote">Get a quote</Link>
              <Link className="btn" to="/shop">Shop ready-to-wear</Link>
            </motion.div>
          </div>
          <motion.div className="hero-media" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 1.2 }}>
            <span className="hero-tape" aria-hidden="true" />
            <Media ratio="3/4.2" label="Hero photo" src={site.hero_image} alt="Ella’s Couture" />
            <div className="hero-note"><b>Made to measure</b>Every piece is cut to your body and finished by hand in Abuja.</div>
            <svg className="badge" viewBox="0 0 120 120" aria-hidden="true">
              <defs><path id="circ" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
              <text><textPath href="#circ">Bespoke · Made to measure · Abuja · </textPath></text>
            </svg>
          </motion.div>
        </div>
      </section>

      <Marquee items={['Bridal Couture', 'Occasion Wear', 'Ready-to-Wear', 'Made to Measure']} />

      <section className="sec">
        <div className="wrap"><ScrollWords className="statement" text="Every piece begins with a conversation and ends with a fitting that feels like it was always yours." /></div>
      </section>

      <Collections />

      <section className="sec light">
        <div className="wrap">
          <p className="kicker">Custom orders</p>
          <Split as="h2" className="h2" text="From first sketch to *final* fitting" />
          <div className="journey" style={{ marginTop: 72, maxWidth: 760 }}>
            {STAGES.map((s, i) => (
              <Reveal key={s} delay={i * 0.04} y={24}>
                <div className="journey-step th done">
                  <span className="th-btn journey-btn"><Icon n={['msg', 'layers', 'ruler', 'stitch', 'user', 'sparkle', 'bag'][i]} /></span>
                  <div><span className="n" style={{ font: '700 11px var(--sans)', letterSpacing: '.22em', color: 'var(--gold-active)' }}>{String(i + 1).padStart(2, '0')}</span><h3 className="h3">{s}</h3><p className="muted">{STAGE_NOTE[s]}</p></div>
                </div>
              </Reveal>
            ))}
          </div>
          <div style={{ marginTop: 56 }}><Link className="btn solid" to="/custom-order">Start a custom order</Link></div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'end', marginBottom: 72 }}>
            <div><p className="kicker">Ready-to-wear</p><Split as="h2" className="h2" text="New *arrivals*" /></div>
            <Link className="btn" to="/shop">Shop all</Link>
          </div>
          <div className="grid shop-grid">
            {products.map((p, i) => <Reveal key={p.id} delay={i * 0.08}><ProductCard product={p} tone={i} /></Reveal>)}
          </div>
        </div>
      </section>

      <ReviewsStrip />

      <section className="sec light" style={{ textAlign: 'center' }}>
        <div className="wrap">
          <p className="kicker">Digital gift cards</p>
          <Split as="h2" className="display" text="Begin *your* piece." />
          <p className="lead" style={{ margin: '32px auto 48px' }}>Give the gift of couture, redeemable on bespoke styling or any ready-to-wear piece.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Magnetic><Link className="btn solid" to="/gift-cards">Buy a gift card</Link></Magnetic>
            <Link className="btn" to="/booking">Book a consultation</Link>
          </div>
        </div>
      </section>
    </>
  )
}
