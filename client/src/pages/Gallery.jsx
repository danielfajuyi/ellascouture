import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Split from '../components/Split'
import Media from '../components/Media'
import { useConfig } from '../context/ConfigContext'

// Replace `src: null` with Cloudinary URLs (or load these from your database).
const RATIOS = ['3/4', '4/5', '1/1', '3/5']
const ITEMS = [
  ['Runway', '3/4'], ['Bridal couture', '4/5'], ['Behind the scenes', '1/1'], ['Runway', '3/5'], ['Bridal couture', '3/4'],
  ['Behind the scenes', '4/5'], ['Runway', '1/1'], ['Bridal couture', '3/5'], ['Behind the scenes', '3/4'],
].map(([cat, ratio], i) => ({ id: i, cat, ratio, src: null }))

export default function Gallery() {
  const { site } = useConfig()
  const real = (site.gallery || []).map((g, i) => ({ id: `r${i}`, cat: g.cat, ratio: RATIOS[i % 4], src: g.src }))
  const items = real.length ? real : ITEMS
  const CATS = ['All', ...new Set(items.map((i) => i.cat))]
  const [cat, setCat] = useState('All')
  const [open, setOpen] = useState(null)
  const shown = items.filter((i) => cat === 'All' || i.cat === cat)
  return (
    <section className="sec top">
      <div className="wrap">
        <p className="kicker">Lookbooks</p>
        <Split as="h1" className="display" text="The *Gallery*" />
        <div className="bar">
          <div className="tabs">
            {CATS.map((c) => (
              <button key={c} className={`tab ${c === cat ? 'on' : ''}`} onClick={() => setCat(c)}>
                {c}{c === cat && <motion.i layoutId="gal-tab" className="tab-ul" />}
              </button>
            ))}
          </div>
        </div>
        <div className="masonry">
          <AnimatePresence mode="popLayout">
            {shown.map((it, i) => (
              <motion.button key={it.id} layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, delay: (i % 3) * 0.06 }}
                onClick={() => setOpen(it)} data-cursor="View" style={{ padding: 0, border: 0, background: 'none', width: '100%' }}>
                <Media src={it.src} ratio={it.ratio} tone={it.id} label={it.cat} />
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="lb" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)} data-cursor="Close">
            <motion.div initial={{ scale: 0.92, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }} style={{ width: 'min(560px,90vw)' }}>
              <Media src={open.src} ratio={open.ratio} tone={open.id} label={open.cat} parallax={false} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
