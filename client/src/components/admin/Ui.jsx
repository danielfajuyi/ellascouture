export function Page({ kicker, title, actions, children }) {
  return (
    <div className="adm-page">
      <header className="adm-head">
        <div><p className="kicker">{kicker}</p><h1 className="h2">{title}</h1></div>
        <div className="row">{actions}</div>
      </header>
      {children}
    </div>
  )
}

export const Kpi = ({ label, value, sub }) => (
  <div className="kpi"><span className="kicker">{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>
)

const TONE = { requested: 'gold', quoted: 'gold', pending_payment: 'gold', deposit_paid: 'gold', paid: 'green', confirmed: 'green', completed: 'green', cancelled: 'red', low: 'red', ok: 'green', booked: 'gold', pending: 'gold', active: 'green', void: 'red', sent: 'green', failed: 'red', income: 'green', expense: 'red' }
export const Badge = ({ s, children }) => <span className={`badge-s ${TONE[s] || ''}`}>{children || String(s).replace('_', ' ')}</span>

export function Modal({ open, title, onClose, children }) {
  if (!open) return null
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 className="h3">{title}</h3><button className="pill" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const Fld = ({ label, children, grow = '1 1 180px' }) => <label className="field" style={{ flex: grow }}><span>{label}</span>{children}</label>

export function Tabs({ items, value, onChange }) {
  return <div className="tabs" style={{ marginBottom: 28 }}>{items.map((t) => <button key={t} className={`tab ${t === value ? 'on' : ''}`} onClick={() => onChange(t)}>{t}{t === value && <i className="tab-ul" />}</button>)}</div>
}

// Income (gold) and expenses (grey) per day
export function BarChart({ data }) {
  if (!data.length) return <p className="muted">No entries in this range.</p>
  const W = 800, H = 240, P = 28
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses]))
  const step = (W - P * 2) / data.length
  const bw = Math.max(2, Math.min(18, step / 2.6))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }} role="img" aria-label="Income and expenses by day">
      <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="currentColor" opacity=".25" />
      {data.map((d, i) => {
        const x = P + i * step + step / 2
        const hi = (d.income / max) * (H - P * 2), he = (d.expenses / max) * (H - P * 2)
        return (
          <g key={d.date}>
            <rect x={x - bw - 1} y={H - P - hi} width={bw} height={hi} fill="#C8A97E" />
            <rect x={x + 1} y={H - P - he} width={bw} height={he} fill="currentColor" opacity=".45" />
            {(data.length <= 12 || i % Math.ceil(data.length / 10) === 0) && <text x={x} y={H - 8} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".6">{d.date.slice(5)}</text>}
          </g>
        )
      })}
    </svg>
  )
}
