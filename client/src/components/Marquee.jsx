export default function Marquee({ items, speed = 40 }) {
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track" style={{ animationDuration: `${speed}s` }}>
        {[0, 1].map((k) => (
          <div className="marquee-row" key={k}>{items.map((t, i) => <span key={i}>{t}<i /></span>)}</div>
        ))}
      </div>
    </div>
  )
}
