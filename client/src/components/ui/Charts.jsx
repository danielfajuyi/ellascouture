import { useId } from 'react'
import { motion } from 'framer-motion'
import { nairaK } from '../../lib/format'

export function Spark({ data = [], height = 60, className, stroke = 'currentColor' }) {
  const id = useId(), W = 300, H = height
  if (data.length < 2) return <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height }}><line x1="0" x2={W} y1={H - 2} y2={H - 2} stroke={stroke} strokeDasharray="3 5" opacity=".4" /></svg>
  const max = Math.max(1, ...data), step = W / (data.length - 1)
  const pts = data.map((v, i) => [i * step, H - 4 - (v / max) * (H - 12)])
  const d = pts.map((p, i) => (i ? `L${p[0].toFixed(1)},${p[1].toFixed(1)}` : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(' ')
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height, overflow: 'visible' }} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={stroke} stopOpacity=".35" /><stop offset="1" stopColor={stroke} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <motion.path d={d} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }} />
    </svg>
  )
}

// Grouped bars: income (gold) vs expenses (muted) per month.
export function TrendBars({ data = [], height = 220 }) {
  const W = 620, H = height, P = { l: 44, r: 8, t: 14, b: 30 }
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses])), nice = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / nice) * nice
  const iw = W - P.l - P.r, ih = H - P.t - P.b, slot = iw / Math.max(1, data.length), bw = Math.min(26, slot / 3)
  const y = (v) => P.t + ih - (v / top) * ih
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Income and expenses by month">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line className="grid" x1={P.l} x2={W - P.r} y1={y(top * f)} y2={y(top * f)} /><text x={P.l - 8} y={y(top * f) + 4} textAnchor="end">{nairaK(top * f)}</text></g>)}
      {data.map((d, i) => {
        const cx = P.l + slot * i + slot / 2
        return (
          <g key={d.key || d.label}>
            <motion.rect x={cx - bw - 2} width={bw} rx="6" fill="url(#gb)" initial={{ y: y(0), height: 0 }} animate={{ y: y(d.income), height: Math.max(0, y(0) - y(d.income)) }} transition={{ duration: 0.9, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }} />
            <motion.rect x={cx + 2} width={bw} rx="6" fill="var(--fg)" opacity=".22" initial={{ y: y(0), height: 0 }} animate={{ y: y(d.expenses), height: Math.max(0, y(0) - y(d.expenses)) }} transition={{ duration: 0.9, delay: i * 0.06 + 0.08, ease: [0.22, 1, 0.36, 1] }} />
            <text x={cx} y={H - 8} textAnchor="middle">{d.label}</text>
          </g>
        )
      })}
      <defs><linearGradient id="gb" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#EBD9B4" /><stop offset="1" stopColor="#B08D58" /></linearGradient></defs>
    </svg>
  )
}

export function Ring({ pct = 0, size = 120, stroke = 10, label, sub }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, pct) / 100) }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="c"><b>{label ?? `${Math.round(pct)}%`}</b>{sub && <span>{sub}</span>}</div>
    </div>
  )
}

// Horizontal share bars (categories, methods…)
export function ShareBars({ items = [], format }) {
  const max = Math.max(1, ...items.map((i) => i.total))
  return (
    <div className="vs" style={{ '--g': '14px' }}>
      {items.map((i) => (
        <div key={i.name}>
          <div className="hs" style={{ marginBottom: 6, fontSize: 13.5 }}><b className="sp ellip" style={{ textTransform: 'capitalize' }}>{i.name}</b><span className="mute num">{format ? format(i.total) : i.total}</span></div>
          <div className="bar-track"><i style={{ width: `${(i.total / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  )
}
