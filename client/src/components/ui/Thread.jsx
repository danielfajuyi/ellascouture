import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import Icon from './Icon'
import { STAGES } from '../../lib/constants'
import { stageIndex } from '../../lib/orders'
import { fmtDate } from '../../lib/format'

const ICON = { Consultation: 'msg', 'Fabric sourcing': 'layers', 'Pattern drafting': 'ruler', Sewing: 'stitch', 'Fitting phase': 'user', Finishing: 'sparkle', Ready: 'bag' }

// The signature element: stage "buttons" sewn along a thread. Solid gold = stitched, dashed = still to come.
export default function Thread({ stage, onPick, vertical, dates = {}, complete }) {
  const cur = complete ? STAGES.length : stageIndex(stage)
  const box = useRef(null)
  useEffect(() => { // on narrow screens, bring the current stage into view inside the strip (not the page)
    const el = box.current, c = el?.querySelector('.th.cur'); if (!el || !c || vertical) return
    el.scrollTo({ left: Math.max(0, c.offsetLeft - el.clientWidth / 2 + c.clientWidth / 2), behavior: 'auto' })
  }, [stage, vertical])
  return (
    <div ref={box} className={`thread ${vertical ? 'vert' : ''}`}>
      {STAGES.map((s, i) => {
        const state = i < cur ? 'done' : i === cur ? 'cur' : ''
        const El = onPick ? 'button' : 'div'
        return (
          <El key={s} className={`th ${state} ${onPick ? 'act' : ''}`} onClick={onPick ? () => onPick(s) : undefined} type={onPick ? 'button' : undefined} aria-label={s} aria-current={state === 'cur' ? 'step' : undefined}>
            <motion.span className="th-btn" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.07, type: 'spring', stiffness: 380, damping: 22 }}>
              <Icon n={state === 'done' ? 'check' : ICON[s]} />
            </motion.span>
            <span>{s}{vertical && <small>{dates[s] ? fmtDate(dates[s].slice(0, 10), { day: 'numeric', month: 'short' }) : state === 'cur' ? 'In progress' : ''}</small>}</span>
          </El>
        )
      })}
    </div>
  )
}
