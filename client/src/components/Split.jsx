import { motion } from 'framer-motion'
import { EASE } from '../lib/constants'

// Word-by-word mask reveal. Wrap a word in *asterisks* to make it italic gold.
export default function Split({ text, as = 'h2', className = '', delay = 0 }) {
  const Tag = motion[as]
  return (
    <Tag className={className} initial="h" whileInView="v" viewport={{ once: true, margin: '-8%' }} aria-label={text.replace(/\*/g, '')}>
      {text.split(' ').map((w, i) => {
        const it = w.startsWith('*')
        return (
          <span key={i} className="mask" aria-hidden="true">
            <motion.span className={`word ${it ? 'it' : ''}`} variants={{ h: { y: '115%' }, v: { y: 0 } }} transition={{ duration: 1, delay: delay + i * 0.06, ease: EASE }}>
              {w.replace(/\*/g, '')}
            </motion.span>{' '}
          </span>
        )
      })}
    </Tag>
  )
}
