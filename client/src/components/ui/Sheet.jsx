import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icon'
import { useMedia } from './kit'

// Side drawer on desktop, bottom sheet on phones. Closes on scrim click and Escape.
export function Sheet({ open, onClose, title, sub, head, foot, children, wide }) {
  const mobile = useMedia('(max-width: 720px)')
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', k); const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    setTimeout(() => ref.current?.focus(), 50)
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [open])
  const v = mobile ? { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' } } : { initial: { x: '104%' }, animate: { x: 0 }, exit: { x: '104%' } }
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="s" className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside key="p" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Panel'} className={`sheet ${mobile ? 'bottom' : 'right'}`} style={!mobile && wide ? { width: 'min(860px,calc(100% - 20px))' } : undefined}
            {...v} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
            {mobile && <div className="sheet-grab" />}
            <div className="sheet-h">
              <div className="sp" style={{ minWidth: 0 }}>{head || <><h3 className="ellip">{title}</h3>{sub && <div className="sub">{sub}</div>}</>}</div>
              <button className="icon-bt" onClick={onClose} aria-label="Close" style={{ width: 40, height: 40 }}><Icon n="x" /></button>
            </div>
            <div className="sheet-b">{children}</div>
            {foot && <div className="sheet-f">{foot}</div>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

export function Modal({ open, onClose, title, sub, foot, children }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose?.(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [open])
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="s" className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div key="m" role="dialog" aria-modal="true" className="modal2" initial={{ opacity: 0, scale: 0.94, y: '-46%', x: '-50%' }} animate={{ opacity: 1, scale: 1, y: '-50%', x: '-50%' }} exit={{ opacity: 0, scale: 0.96, y: '-50%', x: '-50%' }} transition={{ type: 'spring', stiffness: 420, damping: 34 }} style={{ transform: undefined }}>
            <div className="sheet-h"><div className="sp"><h3>{title}</h3>{sub && <div className="sub">{sub}</div>}</div><button className="icon-bt" onClick={onClose} aria-label="Close" style={{ width: 40, height: 40 }}><Icon n="x" /></button></div>
            <div className="sheet-b">{children}</div>
            {foot && <div className="sheet-f">{foot}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

// Small anchored menu. <Menu trigger={<button/>} items={[{label, icon, onClick, on}]} />
import { useState } from 'react'
export function Menu({ trigger, items, align = 'left' }) {
  const [o, setO] = useState(false)
  useEffect(() => { if (!o) return; const h = () => setO(false); setTimeout(() => document.addEventListener('click', h), 0); return () => document.removeEventListener('click', h) }, [o])
  return (
    <span style={{ position: 'relative', display: 'inline-block' }} onClick={(e) => e.stopPropagation()}>
      <span onClick={() => setO(!o)}>{trigger}</span>
      <AnimatePresence>
        {o && <motion.div className="pop" style={{ top: 'calc(100% + 6px)', [align]: 0 }} initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          {items.map((it, i) => <button key={i} className={it.on ? 'on' : ''} onClick={() => { setO(false); it.onClick() }}>{it.icon && <Icon n={it.icon} />}{it.label}</button>)}
        </motion.div>}
      </AnimatePresence>
    </span>
  )
}
