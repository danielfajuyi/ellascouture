import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Split from '../components/Split'
import ProductCard from '../components/ProductCard'
import { api } from '../lib/api'

export default function Shop() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [cat, setCat] = useState('All')
  const [custom, setCustom] = useState(false)
  const [sort, setSort] = useState('new')

  useEffect(() => { api('/products').then(setProducts).catch(() => {}).finally(() => setLoading(false)) }, [])

  const cats = useMemo(() => ['All', ...new Set(products.map((p) => p.category).filter(Boolean))], [products])
  const shown = useMemo(() => {
    let l = products.filter((p) => (cat === 'All' || p.category === cat) && (!custom || p.custom_fit))
    if (sort === 'low') l = [...l].sort((a, b) => a.price_ngn - b.price_ngn)
    if (sort === 'high') l = [...l].sort((a, b) => b.price_ngn - a.price_ngn)
    return l
  }, [products, cat, custom, sort])

  return (
    <section className="sec top">
      <div className="wrap">
        <p className="kicker">Ready-to-wear</p>
        <Split as="h1" className="display" text="The *Shop*" />
        <div className="bar">
          <div className="tabs">
            {cats.map((c) => (
              <button key={c} className={`tab ${c === cat ? 'on' : ''}`} onClick={() => setCat(c)}>
                {c}{c === cat && <motion.i layoutId="shop-tab" className="tab-ul" />}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 28 }}>
            <label className="row" style={{ gap: 10, fontSize: 14 }}><input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} /> Custom fit</label>
            <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: 'auto', fontSize: 14 }}>
              <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        {loading ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="muted">No pieces found.</p> : (
          <div className="grid shop-grid">
            <AnimatePresence mode="popLayout">
              {shown.map((p, i) => (
                <motion.div layout key={p.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.6, delay: (i % 4) * 0.05 }}>
                  <ProductCard product={p} tone={i} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  )
}
