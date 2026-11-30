import { useMemo } from 'react'
import { qrMatrix } from '../../lib/qr'

// Always dark-on-white with a quiet zone, whatever the theme: phone cameras need that contrast.
export default function QrCode({ text, size = 200 }) {
  const m = useMemo(() => { try { return qrMatrix(text) } catch { return null } }, [text])
  if (!m) return null
  const n = m.length, q = 4
  const d = m.flatMap((row, y) => row.map((b, x) => (b ? `M${x + q} ${y + q}h1v1h-1z` : ''))).join('')
  return (
    <svg viewBox={`0 0 ${n + q * 2} ${n + q * 2}`} width={size} height={size} role="img" aria-label="QR code for your authenticator app" shapeRendering="crispEdges" style={{ borderRadius: 14, background: '#fff', display: 'block' }}>
      <path d={d} fill="#15110d" />
    </svg>
  )
}
