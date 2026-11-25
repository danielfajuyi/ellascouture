import { useEffect, useState } from 'react'
import { chime } from '../../lib/sound'

// Gold sequins for happy moments: fireConfetti()
export const fireConfetti = () => { window.dispatchEvent(new Event('ellas:confetti')); chime('win') }
const COLORS = ['#EBD9B4', '#C8A97E', '#B08D58', '#F6EBD3', '#8FC59E', '#F0EAE0']
export function ConfettiHost() {
  const [bits, setBits] = useState([])
  useEffect(() => {
    const go = () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const k = Date.now()
      setBits(Array.from({ length: 70 }, (_, i) => ({ k: `${k}-${i}`, l: 10 + Math.random() * 80, dx: `${(Math.random() - 0.5) * 360}px`, rot: `${(Math.random() - 0.5) * 900}deg`, d: Math.random() * 0.5, c: COLORS[i % COLORS.length], w: 6 + Math.random() * 6 })))
      setTimeout(() => setBits([]), 3200)
    }
    window.addEventListener('ellas:confetti', go); return () => window.removeEventListener('ellas:confetti', go)
  }, [])
  if (!bits.length) return null
  return <div className="confetti" aria-hidden="true">{bits.map((b) => <i key={b.k} style={{ left: `${b.l}%`, background: b.c, width: b.w, '--dx': b.dx, '--rot': b.rot, animationDelay: `${b.d}s` }} />)}</div>
}
