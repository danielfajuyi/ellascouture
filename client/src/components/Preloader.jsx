import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

export default function Preloader({ onDone }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let v = 0
    const id = setInterval(() => {
      v = Math.min(100, v + Math.ceil(Math.random() * 9))
      setN(v)
      if (v >= 100) { clearInterval(id); setTimeout(onDone, 350) }
    }, 60)
    return () => clearInterval(id)
  }, [])
  return (
    <motion.div className="preloader" exit={{ y: '-100%' }} transition={{ duration: 1, ease: [0.76, 0, 0.24, 1] }}>
      <img src="/logo.png" alt="" className="pre-logo" />
      <div className="pre-count">{String(n).padStart(3, '0')}</div>
      <div className="pre-bar"><i style={{ transform: `scaleX(${n / 100})` }} /></div>
    </motion.div>
  )
}
