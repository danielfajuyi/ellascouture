import { MEASURE_FIELDS, fieldLabel } from '../../lib/constants'
import { showVal } from '../../lib/measure'

// Fashion-croquis silhouette, generated once. Measurements are stored in cm and shown in the chosen unit.
const BODY = "M169,96C168.8,97.7 171.2,103.0 168.0,106.0C164.8,109.0 156.7,111.7 150.0,114.0C143.3,116.3 132.8,118.3 128.0,120.0C123.2,121.7 120.5,121.0 121.0,124.0C121.5,127.0 128.0,132.7 131.0,138.0C134.0,143.3 137.5,149.3 139.0,156.0C140.5,162.7 138.8,169.7 140.0,178.0C141.2,186.3 144.0,196.0 146.0,206.0C148.0,216.0 152.0,226.7 152.0,238.0C152.0,249.3 149.0,262.7 146.0,274.0C143.0,285.3 136.2,295.0 134.0,306.0C131.8,317.0 132.3,327.7 133.0,340.0C133.7,352.3 136.5,366.7 138.0,380.0C139.5,393.3 140.5,407.5 142.0,420.0C143.5,432.5 146.3,441.7 147.0,455.0C147.7,468.3 145.5,485.0 146.0,500.0C146.5,515.0 148.3,528.7 150.0,545.0C151.7,561.3 155.7,585.2 156.0,598.0C156.3,610.8 153.7,616.3 152.0,622.0C150.3,627.7 144.3,629.7 146.0,632.0C147.7,634.3 157.8,636.3 162.0,636.0C166.2,635.7 169.7,636.0 171.0,630.0C172.3,624.0 169.8,614.2 170.0,600.0C170.2,585.8 171.5,561.7 172.0,545.0C172.5,528.3 172.8,515.0 173.0,500.0C173.2,485.0 172.7,471.7 173.0,455.0C173.3,438.3 173.8,418.8 175.0,400.0C176.2,381.2 179.2,351.7 180.0,342.0L180,342C180.8,351.7 183.8,381.2 185.0,400.0C186.2,418.8 186.7,438.3 187.0,455.0C187.3,471.7 186.8,485.0 187.0,500.0C187.2,515.0 187.5,528.3 188.0,545.0C188.5,561.7 189.8,585.8 190.0,600.0C190.2,614.2 187.7,624.0 189.0,630.0C190.3,636.0 193.8,635.7 198.0,636.0C202.2,636.3 212.3,634.3 214.0,632.0C215.7,629.7 209.7,627.7 208.0,622.0C206.3,616.3 203.7,610.8 204.0,598.0C204.3,585.2 208.3,561.3 210.0,545.0C211.7,528.7 213.5,515.0 214.0,500.0C214.5,485.0 212.3,468.3 213.0,455.0C213.7,441.7 216.5,432.5 218.0,420.0C219.5,407.5 220.5,393.3 222.0,380.0C223.5,366.7 226.3,352.3 227.0,340.0C227.7,327.7 228.2,317.0 226.0,306.0C223.8,295.0 217.0,285.3 214.0,274.0C211.0,262.7 208.0,249.3 208.0,238.0C208.0,226.7 212.0,216.0 214.0,206.0C216.0,196.0 218.8,186.3 220.0,178.0C221.2,169.7 219.5,162.7 221.0,156.0C222.5,149.3 226.0,143.3 229.0,138.0C232.0,132.7 238.5,127.0 239.0,124.0C239.5,121.0 236.8,121.7 232.0,120.0C227.2,118.3 216.7,116.3 210.0,114.0C203.3,111.7 195.2,109.0 192.0,106.0C188.8,103.0 191.2,97.7 191.0,96.0Z"
const ARM_L = "M124,118C121.3,123.3 112.7,136.3 108.0,150.0C103.3,163.7 99.3,183.3 96.0,200.0C92.7,216.7 90.7,233.3 88.0,250.0C85.3,266.7 82.7,285.7 80.0,300.0C77.3,314.3 74.3,326.7 72.0,336.0C69.7,345.3 65.3,351.7 66.0,356.0C66.7,360.3 72.7,362.7 76.0,362.0C79.3,361.3 83.3,359.0 86.0,352.0C88.7,345.0 89.7,333.7 92.0,320.0C94.3,306.3 97.0,285.0 100.0,270.0C103.0,255.0 106.3,243.3 110.0,230.0C113.7,216.7 118.0,203.0 122.0,190.0C126.0,177.0 132.0,158.3 134.0,152.0Z"
const ARM_R = "M236,118C238.7,123.3 247.3,136.3 252.0,150.0C256.7,163.7 260.7,183.3 264.0,200.0C267.3,216.7 269.3,233.3 272.0,250.0C274.7,266.7 277.3,285.7 280.0,300.0C282.7,314.3 285.7,326.7 288.0,336.0C290.3,345.3 294.7,351.7 294.0,356.0C293.3,360.3 287.3,362.7 284.0,362.0C280.7,361.3 276.7,359.0 274.0,352.0C271.3,345.0 270.3,333.7 268.0,320.0C265.7,306.3 263.0,285.0 260.0,270.0C257.0,255.0 253.7,243.3 250.0,230.0C246.3,216.7 242.0,203.0 238.0,190.0C234.0,177.0 228.0,158.3 226.0,152.0Z"

const PW = 76, PH = 40
export default function BodyMap({ values = {}, unit = 'in', active, onSelect, fields = MEASURE_FIELDS, compact }) {
  const girths = fields.filter((f) => f.kind !== 'length' && f.x), lengths = fields.filter((f) => f.kind === 'length')
  const Pill = ({ f, x, y }) => {
    const v = showVal(values[f.key], unit), on = active === f.key
    return (
      <g className={`bm-pill ${v ? '' : 'empty'} ${on ? 'on' : ''}`} transform={`translate(${x} ${y})`} onClick={() => onSelect?.(f.key)} role="button" tabIndex={0} aria-label={`${fieldLabel(f)} ${v || 'not set'}`} onKeyDown={(e) => e.key === 'Enter' && onSelect?.(f.key)}>
        <rect width={PW} height={PH} rx="13" />
        <text className="v" x={PW / 2} y="19" textAnchor="middle">{v || '—'}</text>
        <text className="l" x={PW / 2} y="32" textAnchor="middle" style={{ fill: on ? '#1a1511' : undefined }}>{fieldLabel(f).toUpperCase()}</text>
      </g>
    )
  }
  return (
    <div className="bodymap">
      <svg viewBox="-84 0 528 660" role="group" aria-label="Body measurement map">
        <ellipse className="bm-body" cx="180" cy="52" rx="25" ry="31" />
        <rect className="bm-body" x="169" y="78" width="22" height="26" rx="8" style={{ stroke: 'none' }} />
        <path className="bm-body" d={ARM_L} /><path className="bm-body" d={ARM_R} /><path className="bm-body" d={BODY} />
        {girths.map((f) => {
          const left = f.side === 'L', px = left ? -78 : 362, py = (f.ly || f.y) - PH / 2
          const ex = left ? px + PW : px
          return (
            <g key={f.key}>
              <path className="bm-line" d={`M${ex} ${py + PH / 2} L${f.x} ${f.y}`} fill="none" />
              <circle className="bm-dot" cx={f.x} cy={f.y} r="4.5" />
              <Pill f={f} x={px} y={py} />
            </g>
          )
        })}
      </svg>
      {lengths.length > 0 && !compact && (
        <div className="mchips" style={{ marginTop: 14, justifyContent: 'center' }}>
          {lengths.map((f) => {
            const v = showVal(values[f.key], unit)
            return <button key={f.key} type="button" className="mchip" onClick={() => onSelect?.(f.key)} style={{ cursor: 'pointer', borderColor: active === f.key ? 'var(--gold)' : undefined, background: active === f.key ? 'color-mix(in srgb,var(--gold) 20%,transparent)' : undefined }}><span>{fieldLabel(f)}</span><b>{v || '—'}</b></button>
          })}
        </div>
      )}
    </div>
  )
}
