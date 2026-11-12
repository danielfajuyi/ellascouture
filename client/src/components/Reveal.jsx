import { motion } from 'framer-motion'
import { EASE } from '../lib/constants'

export default function Reveal({ children, delay = 0, y = 40, className, style }) {
  return (
    <motion.div className={className} style={style} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.9, delay, ease: EASE }}>
      {children}
    </motion.div>
  )
}
