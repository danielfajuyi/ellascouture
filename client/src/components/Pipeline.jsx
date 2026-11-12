import { motion } from 'framer-motion'
import { STAGES, EASE } from '../lib/constants'

export default function Pipeline({ stage }) {
  const cur = Math.max(0, STAGES.indexOf(stage))
  return (
    <div className="pipe">
      <div className="pipe-in">
        <div className="pipe-track">
          <motion.i className="pipe-fill" initial={{ scaleX: 0 }} whileInView={{ scaleX: cur / STAGES.length }} viewport={{ once: true }} transition={{ duration: 1.4, ease: EASE }} />
        </div>
        <div className="pipe-steps">
          {STAGES.map((s, i) => (
            <div key={s} className={`pipe-step ${i <= cur ? 'on' : ''} ${i === cur ? 'cur' : ''}`}><b /><span>{s}</span></div>
          ))}
        </div>
      </div>
    </div>
  )
}
