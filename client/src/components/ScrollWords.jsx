import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'

function W({ w, p, range }) {
  const o = useTransform(p, range, [0.16, 1])
  return <motion.span style={{ opacity: o }}>{w} </motion.span>
}

// Text that lights up word by word as you scroll.
export default function ScrollWords({ text, className }) {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.5'] })
  const words = text.split(' ')
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => <W key={i} w={w} p={p} range={[i / words.length, (i + 1) / words.length]} />)}
    </p>
  )
}
