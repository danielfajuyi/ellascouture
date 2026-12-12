import { useEffect, useRef, useState } from 'react'
import { Btn } from './ui/kit'

// A small drawing area for a hand-drawn signature (optional: the typed name is what counts). No libraries.
export default function SignaturePad({ onChange, height = 150 }) {
  const ref = useRef(null), drawing = useRef(false), last = useRef(null), [empty, setEmpty] = useState(true)
  useEffect(() => {
    const c = ref.current, dpr = 1, w = c.clientWidth || 480
    c.width = Math.round(w * dpr); c.height = Math.round(height * dpr)
    const g = c.getContext('2d'); g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1b1712'
  }, [height])
  const pt = (e) => { const r = ref.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * ref.current.width, ((e.clientY - r.top) / r.height) * ref.current.height] }
  const down = (e) => { e.preventDefault(); ref.current.setPointerCapture?.(e.pointerId); drawing.current = true; last.current = pt(e) }
  const move = (e) => {
    if (!drawing.current) return
    e.preventDefault()
    const g = ref.current.getContext('2d'), p = pt(e), [x, y] = last.current
    g.beginPath(); g.moveTo(x, y); g.lineTo(p[0], p[1]); g.stroke(); last.current = p
    if (empty) setEmpty(false)
  }
  const up = () => { if (!drawing.current) return; drawing.current = false; onChange?.(ref.current.toDataURL('image/png')) }
  const clear = () => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setEmpty(true); onChange?.(null) }
  return (
    <div>
      <div style={{ border: '1.5px dashed var(--line2, var(--line))', borderRadius: 14, background: '#fbf8f1', position: 'relative', touchAction: 'none' }}>
        <canvas ref={ref} style={{ width: '100%', height, display: 'block', borderRadius: 14, cursor: 'crosshair', touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} aria-label="Draw your signature here" />
        {empty && <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#a39a88', fontSize: 14, pointerEvents: 'none', fontStyle: 'italic' }}>Draw your signature here (optional)</span>}
      </div>
      <div style={{ marginTop: 8 }}><Btn size="sm" variant="ghost" icon="undo" onClick={clear} disabled={empty}>Clear</Btn></div>
    </div>
  )
}
