import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icon'
import { api } from '../../lib/api'
import { useDebounced } from './kit'
import { orderNo } from '../../lib/orders'

// ⌘K / Ctrl+K: jump anywhere, find a customer or an order, run an action.
export default function Palette({ open, onClose, go, actions = [] }) {
  const [q, setQ] = useState(''), [res, setRes] = useState({ clients: [], orders: [] }), [i, setI] = useState(0)
  const dq = useDebounced(q, 200), inp = useRef(null)
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => inp.current?.focus(), 30) } }, [open])
  useEffect(() => { if (open && dq.trim().length >= 2) api(`/admin/search?q=${encodeURIComponent(dq.trim())}`).then((r) => setRes({ clients: r?.clients || [], orders: r?.orders || [] })).catch(() => {}); else setRes({ clients: [], orders: [] }) }, [dq, open])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase(), out = []
    const acts = actions.filter((a) => !t || a.label.toLowerCase().includes(t))
    if (acts.length) out.push({ g: t ? 'Go to & do' : 'Quick actions', items: acts.map((a) => ({ ...a, run: a.run })) })
    if (res.clients.length) out.push({ g: 'Customers', items: res.clients.map((c) => ({ icon: 'user', label: c.full_name || 'Customer', hint: c.phone || c.email || '', run: () => go(`/admin/customers/${c.id}`) })) })
    if (res.orders.length) out.push({ g: 'Orders', items: res.orders.map((o) => ({ icon: 'orders', label: `${orderNo(o)} · ${o.profiles?.full_name || 'Customer'}`, hint: o.stage, run: () => go(`/admin/orders?o=${o.id}`) })) })
    return out
  }, [q, res, actions])
  const flat = rows.flatMap((r) => r.items)
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(flat.length - 1, x + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
    if (e.key === 'Enter' && flat[i]) { flat[i].run(); onClose() }
    if (e.key === 'Escape') onClose()
  }
  let n = -1
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" style={{ zIndex: 290 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div className="pal" role="dialog" aria-label="Command palette" initial={{ opacity: 0, y: -16, x: '-50%', scale: 0.97 }} animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }} exit={{ opacity: 0, y: -10, x: '-50%' }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <div className="pal-in"><Icon n="search" /><input ref={inp} value={q} onChange={(e) => { setQ(e.target.value); setI(0) }} onKeyDown={key} placeholder="Search customers, orders, or type a command…" /><span className="kbd">esc</span></div>
            <div className="pal-list">
              {rows.length === 0 && <p className="mute tc" style={{ padding: 28 }}>No results for “{q}”.</p>}
              {rows.map((r) => (
                <div key={r.g}><div className="pal-grp">{r.g}</div>
                  {r.items.map((it) => { n++; const idx = n; return <button key={it.label + idx} className={`pal-i ${idx === i ? 'on' : ''}`} onMouseEnter={() => setI(idx)} onClick={() => { it.run(); onClose() }}><Icon n={it.icon} />{it.label}{it.hint && <small>{it.hint}</small>}</button> })}
                </div>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
