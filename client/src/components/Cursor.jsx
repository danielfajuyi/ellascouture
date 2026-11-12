import { useEffect, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'

export default function Cursor() {
  const x = useMotionValue(-100), y = useMotionValue(-100)
  const sx = useSpring(x, { stiffness: 600, damping: 45 }), sy = useSpring(y, { stiffness: 600, damping: 45 })
  const [s, setS] = useState({ hover: false, label: '' })

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    const move = (e) => { x.set(e.clientX); y.set(e.clientY) }
    const over = (e) => {
      const t = e.target.closest?.('a,button,[data-cursor],input,select,textarea,label,summary')
      setS({ hover: !!t, label: t?.dataset?.cursor || '' })
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseover', over)
    document.documentElement.classList.add('has-cursor')
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseover', over)
      document.documentElement.classList.remove('has-cursor')
    }
  }, [])

  const size = s.label ? 88 : s.hover ? 44 : 12
  return (
    <motion.div className="cursor" style={{ x: sx, y: sy }}>
      <motion.div className="cursor-dot" animate={{ width: size, height: size }} transition={{ duration: 0.35 }}>{s.label}</motion.div>
    </motion.div>
  )
}
