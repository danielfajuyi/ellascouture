import { useState } from 'react'

const path = 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z'
// <Stars value={4} /> shows a rating. <Stars value={r} onChange={setR} size={40} /> lets someone choose one.
export default function Stars({ value = 0, onChange, size = 18, label }) {
  const [hover, setHover] = useState(0), shown = hover || value
  return (
    <span role={onChange ? 'radiogroup' : 'img'} aria-label={label || `${value} out of 5 stars`} style={{ display: 'inline-flex', gap: onChange ? 8 : 2, verticalAlign: 'middle' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= shown
        const star = <svg viewBox="0 0 24 24" width={size} height={size} fill={on ? 'var(--gold)' : 'none'} stroke="var(--gold)" strokeWidth="1.6" strokeLinejoin="round" style={{ transition: 'transform .2s', transform: onChange && hover === n ? 'scale(1.15)' : 'none' }}><path d={path} /></svg>
        return onChange
          ? <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} style={{ background: 'none', border: 0, padding: 2, cursor: 'pointer', lineHeight: 0 }}>{star}</button>
          : <span key={n} style={{ lineHeight: 0 }}>{star}</span>
      })}
    </span>
  )
}
