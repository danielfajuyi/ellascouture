import Icon from './ui/Icon'
import { Chip } from './ui/kit'
import { fmtDate } from '../lib/format'

const TONE = { on_track: ['t-sage', 'On track'], tight: ['t-amber', 'Book soon'], at_risk: ['t-rose', 'Needs attention'], impossible: ['t-rose', 'Too soon'], past: ['t-mute', 'Past'] }
const DOT = { done: 'var(--t-sage)', late: 'var(--t-rose)', soon: 'var(--t-amber)', upcoming: 'var(--line2, var(--line))' }

// The event countdown: dates worked backwards from the event, strung on a running-stitch thread.
export default function EventTimeline({ timeline, eventName, compact, staff }) {
  if (!timeline) return null
  const [tone, label] = TONE[timeline.status] || TONE.on_track
  return (
    <div className="evt">
      <div className="hs wrapx" style={{ '--g': '10px', alignItems: 'center' }}>
        <b className="serif num" style={{ fontSize: compact ? 30 : 44, lineHeight: 1 }}>{Math.max(0, timeline.daysToEvent)}</b>
        <span className="mute" style={{ fontSize: 13.5 }}>days to {eventName || 'your event'}</span>
        <span className="sp" />
        <Chip tone={tone} dot>{label}</Chip>
      </div>
      <p style={{ margin: '10px 0 14px', fontSize: 14.5, lineHeight: 1.55 }}>{timeline.headline}</p>
      {!compact && (
        <ol className="evt-list">
          {timeline.milestones.map((m) => (
            <li key={m.key} className={`evt-i ${m.state}`}>
              <span className="evt-dot" style={{ background: m.state === 'upcoming' ? 'var(--card)' : DOT[m.state], borderColor: DOT[m.state] }}>{m.state === 'done' && <Icon n="check" size={11} />}</span>
              <div className="sp"><b>{m.label}</b>{!staff && m.note && <small className="mute" style={{ display: 'block' }}>{m.note}</small>}</div>
              <span className="evt-date num">{fmtDate(m.date)}{m.overridden && staff ? ' ✎' : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
