import { forwardRef, useEffect, useId, useRef, useState } from 'react'
import { animate, motion, useInView } from 'framer-motion'
import Icon from './Icon'
import { initials, naira } from '../../lib/format'

export const cx = (...a) => a.filter(Boolean).join(' ')

/* ---------- buttons / chips ---------- */
export function Btn({ variant = '', size = '', icon, iconRight, busy, block, className, children, as: As = 'button', ...p }) {
  return (
    <As className={cx('bt', variant, size, block && 'block', busy && 'busy', !children && 'ic', className)} disabled={busy || p.disabled} {...p}>
      {icon && <Icon n={icon} />}{children}{iconRight && <Icon n={iconRight} />}
    </As>
  )
}
export const Chip = ({ tone = 't-gold', icon, dot, sm, solid, children, className }) => (
  <span className={cx('chip', tone, sm && 'sm', solid && 'solid', className)}>{dot && <i className="dot" />}{icon && <Icon n={icon} />}{children}</span>
)
export function FChips({ items, value, onChange }) { // [[key,label,count?]]
  return (
    <div className="fchips" role="tablist">
      {items.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} className={cx('fchip', value === k && 'on')} onClick={() => onChange(k)}>
          {value === k && <Icon n="check" />}{l}{n != null && <small>{n}</small>}
        </button>
      ))}
    </div>
  )
}
export function Seg({ items, value, onChange, block, id }) { // [[key,label,icon?]]
  const u = useId()
  return (
    <div className={cx('seg', block && 'block')}>
      {items.map(([k, l, ic, tip]) => (
        <button key={k} className={cx(value === k && 'on')} onClick={() => onChange(k)} aria-label={tip || l} title={tip || l} aria-pressed={value === k}>
          {value === k && <motion.i layoutId={`seg-${id || u}`} className="seg-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          {ic && <Icon n={ic} />}{l && <span className={ic ? 'hide-m' : ''}>{l}</span>}
        </button>
      ))}
    </div>
  )
}
export function TabBar({ items, value, onChange, id = 'tb' }) { // [[key,label,count?]]
  return (
    <div className="tabbar" role="tablist">
      {items.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} className={cx(value === k && 'on')} onClick={() => onChange(k)}>
          {l}{n != null && n !== '' && <small>{n}</small>}
          {value === k && <motion.i layoutId={`ul-${id}`} className="ul" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
        </button>
      ))}
    </div>
  )
}
export const Switch = ({ on, onChange, label }) => <button type="button" role="switch" aria-checked={!!on} aria-label={label} className={cx('sw', on && 'on')} onClick={() => onChange(!on)}><i /></button>
export function Pickers({ items, value, onChange, multi }) {
  const is = (i) => (multi ? value?.includes(i) : value === i)
  const click = (i) => onChange(multi ? (value?.includes(i) ? value.filter((x) => x !== i) : [...(value || []), i]) : i)
  return <div className="pickers">{items.map((i) => <button type="button" key={i} className={cx('pick', is(i) && 'on')} onClick={() => click(i)}>{i}</button>)}</div>
}

/* ---------- fields ---------- */
export const Field = forwardRef(function Field({ label, hint, bad, affix, className, children, ...p }, ref) {
  return (
    <div className={cx('fl', bad && 'bad', className)} style={p.style}>
      <input ref={ref} placeholder=" " {...p} style={undefined} />
      <label>{label}</label>
      {affix && <span className="affix">{affix}</span>}
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
})
export const Area = ({ label, hint, ...p }) => <div className="fl"><textarea placeholder=" " {...p} /><label>{label}</label>{hint && <div className="hint">{hint}</div>}</div>
export const Select = ({ label, children, hint, ...p }) => <div className="fl sel"><select {...p}>{children}</select><label>{label}</label>{hint && <div className="hint">{hint}</div>}</div>
export function SearchBox({ value, onChange, placeholder = 'Search…', autoFocus }) {
  return <label className="search"><Icon n="search" /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} /></label>
}
export const Msg = ({ tone = 'rose', children }) => children ? <div className="msg" style={{ '--c': `var(--t-${tone})` }}><Icon n={tone === 'rose' ? 'alert' : tone === 'sage' ? 'check' : 'info'} /><span>{children}</span></div> : null

/* ---------- display ---------- */
export function Avatar({ name, src, size = '', tone, ring }) {
  const hue = ['gold', 'sage', 'rose', 'amber', 'sky', 'plum']
  const t = tone || hue[[...String(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % hue.length]
  return <span className={cx('av', size, ring && 'ring')} style={{ '--c': `var(--t-${t})` }}>{src ? <img src={src} alt="" /> : initials(name)}</span>
}
export function CountUp({ value, format = naira, ms = 1100 }) {
  const ref = useRef(null), inView = useInView(ref, { once: true })
  const [v, setV] = useState(0)
  useEffect(() => { if (!inView) return; const c = animate(0, Number(value) || 0, { duration: ms / 1000, ease: [0.22, 1, 0.36, 1], onUpdate: setV }); return () => c.stop() }, [value, inView])
  return <span ref={ref} className="num">{format(Math.round(v))}</span>
}
export function Stat({ icon, label, value, foot, tone = 'gold', onClick, money, format, neg, pos, children }) {
  return (
    <motion.div className={cx('card stat', onClick && 'click')} style={{ '--c': `var(--t-${tone})` }} onClick={onClick} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
      <div className="stat-top"><span className="stat-ic"><Icon n={icon} /></span>{label}</div>
      <div className={cx('stat-v', neg && 'neg', pos && 'pos')}>{typeof value === 'number' ? <CountUp value={value} format={money ? (format || naira) : (n) => n.toLocaleString()} /> : value}</div>
      {foot && <div className="stat-f">{foot}</div>}{children}
    </motion.div>
  )
}
export const Skeleton = ({ h = 20, w = '100%', r }) => <div className="sk" style={{ height: h, width: w, borderRadius: r }} />
export function Loading({ rows = 3, h = 84 }) { return <div className="vs">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={h} r={20} />)}</div> }
export function Empty({ icon = 'sparkle', title, text, action }) {
  return (
    <div className="empty">
      <svg className="art" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="48" cy="48" r="38" strokeDasharray="3 6" /><circle cx="48" cy="48" r="26" opacity=".5" /><g transform="translate(30 30) scale(1.5)"><Icon n={icon} size={24} /></g></svg>
      <h4>{title}</h4>{text && <p>{text}</p>}{action}
    </div>
  )
}
export const Banner = ({ tone = 'gold', icon = 'info', title, children, action }) => (
  <div className="banner" style={{ '--c': `var(--t-${tone})` }}><Icon n={icon} /><div className="sp"><b>{title}</b> <span>{children}</span></div>{action}</div>
)
export const Card = ({ title, big, action, pad = true, className, children, ...p }) => (
  <section className={cx('card', pad && 'pad', className)} {...p}>
    {(title || action) && <div className="card-h"><h3 className={cx('card-t', big && 'big')}>{title}</h3>{action}</div>}
    {children}
  </section>
)
export function Page({ kicker, title, sub, actions, back, children }) {
  return (
    <motion.div className="page" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      {back}
      {(title || kicker) && (
        <header className="pg-head">
          <div><p className="pg-kick">{kicker}</p><h1 className="pg-title">{title}</h1>{sub && <p className="pg-sub">{sub}</p>}</div>
          {actions && <div className="pg-actions">{actions}</div>}
        </header>
      )}
      {children}
    </motion.div>
  )
}
export const Money = ({ v, className }) => <span className={cx('num', className)}>{naira(v)}</span>
export function PayBar({ total, paid, tone }) {
  const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0
  return <div className={cx('bar-track', tone || (pct >= 100 ? 'sage' : ''))}><i style={{ width: `${pct}%` }} /></div>
}

/* ---------- hooks ---------- */
export function useMedia(q) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => { const mq = window.matchMedia(q), h = () => setM(mq.matches); mq.addEventListener('change', h); h(); return () => mq.removeEventListener('change', h) }, [q])
  return m
}
// Load data from the API with loading + error + reload.
import { api } from '../../lib/api'
export function useApi(path, deps = []) {
  const [data, setData] = useState(null), [err, setErr] = useState(''), [loading, setLoading] = useState(true)
  const load = () => { setLoading(true); return api(path).then((d) => { setData(d); setErr('') }).catch((e) => setErr(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { if (path) load() }, [path, ...deps])
  return { data, setData, err, loading, reload: load }
}
export function useDebounced(v, ms = 250) { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms]); return d }
