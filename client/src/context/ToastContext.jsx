import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from '../components/ui/Icon'
import { chime } from '../lib/sound'

const Ctx = createContext(() => {})
export const useToast = () => useContext(Ctx)

// toast('Saved'), toast('Oops', { tone: 'rose' }), toast('Moved', { action: { label: 'Undo', run } })
export function ToastProvider({ children }) {
  const [list, setList] = useState([])
  const id = useRef(0)
  const toast = useCallback((text, { tone = 'sage', action, ms = 4200 } = {}) => {
    const k = ++id.current
    setList((l) => [...l.slice(-2), { k, text, tone, action }])
    chime(tone === 'rose' ? 'err' : 'ok')
    setTimeout(() => setList((l) => l.filter((t) => t.k !== k)), ms)
  }, [])
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        <AnimatePresence>
          {list.map((t) => (
            <motion.div key={t.k} className="toast" layout initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
              <span className="ti" style={{ '--c': `var(--t-${t.tone})` }}><Icon n={t.tone === 'rose' ? 'alert' : 'check'} /></span>
              <span>{t.text}</span>
              {t.action && <button onClick={() => { t.action.run(); setList((l) => l.filter((x) => x.k !== t.k)) }}>{t.action.label}</button>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
