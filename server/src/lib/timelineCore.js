// Event countdown: work BACKWARDS from the event date to the dates the studio and the client must hit.
// PURE (no database, no clock): give it today's date and the order, get back milestones and a plain-English status.
export const DEFAULT_TIMELINE = {
  lead_days: { standard: 28, Bridal: 56 },   // days of production from start to "Ready"
  buffer_days: { standard: 3, Bridal: 7 },   // spare days between "Ready" and the event
  alteration_days: 4,                         // between the final fitting and "Ready"
  fitting_gap_days: 14,                       // first fitting this many days before the final fitting
  measure_days_before_start: 3,               // measurements are needed this long before production starts
  rush_min_days: 14,                          // the fastest the studio can do it, with a rush
  soon_days: 3,
}
export const STAGE_ORDER = ['Consultation', 'Fabric sourcing', 'Pattern drafting', 'Sewing', 'Fitting phase', 'Finishing', 'Ready']

const DAY = 86_400_000
const dayNum = (s) => Math.round(Date.parse(`${String(s).slice(0, 10)}T12:00:00Z`) / DAY)
export const daysBetween = (a, b) => dayNum(b) - dayNum(a) // b - a
export const addDays = (s, n) => new Date((dayNum(s) + n) * DAY).toISOString().slice(0, 10)
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))
const cfgOf = (c) => ({ ...DEFAULT_TIMELINE, ...(c || {}), lead_days: { ...DEFAULT_TIMELINE.lead_days, ...(c?.lead_days || {}) }, buffer_days: { ...DEFAULT_TIMELINE.buffer_days, ...(c?.buffer_days || {}) } })
const pickBy = (table, occasion) => Number(table[occasion] ?? table.standard)

export const leadDaysFor = (occasion, config) => pickBy(cfgOf(config).lead_days, occasion)
export const bufferDaysFor = (occasion, config) => pickBy(cfgOf(config).buffer_days, occasion)
const nice = (s) => new Date(`${s}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// The dates, before any manual changes by the studio.
export function planDates({ eventDate, occasion, config }) {
  const c = cfgOf(config)
  const lead = leadDaysFor(occasion, c), buffer = bufferDaysFor(occasion, c)
  const ready = addDays(eventDate, -buffer)
  const final_fitting = addDays(ready, -c.alteration_days)
  const start_by = addDays(ready, -lead)
  let first_fitting = addDays(final_fitting, -c.fitting_gap_days)
  if (daysBetween(start_by, first_fitting) < 5) first_fitting = addDays(start_by, Math.max(5, Math.floor(daysBetween(start_by, final_fitting) / 2))) // never before the work has begun
  const measurements_by = addDays(start_by, -c.measure_days_before_start)
  return { measurements_by, start_by, first_fitting, final_fitting, ready, event: eventDate, lead, buffer }
}

const LABELS = {
  measurements_by: ['Measurements in', 'Your measurements are needed so the pattern can be drafted'],
  start_by: ['Book and pay your deposit', 'Production starts once your deposit is paid'],
  first_fitting: ['First fitting', 'We check fit and shape on you'],
  final_fitting: ['Final fitting', 'Last adjustments before finishing'],
  ready: ['Ready for collection', 'Finished, pressed and waiting for you'],
  event: ['Your event', ''],
}
const ORDER = ['measurements_by', 'start_by', 'first_fitting', 'final_fitting', 'ready', 'event']

// order: { event_date, stage, status, occasion, created_at, production_started_on, timeline_overrides }
// extra: { today, measurementsDone, depositPaid, config }
export function buildTimeline(order, { today, measurementsDone = false, depositPaid = false, config } = {}) {
  const eventDate = order?.event_date
  if (!isDate(eventDate) || !isDate(today)) return null
  const c = cfgOf(config)
  const plan = planDates({ eventDate, occasion: order.occasion, config: c })
  const ov = order.timeline_overrides && typeof order.timeline_overrides === 'object' ? order.timeline_overrides : {}
  const date = (k) => (isDate(ov[k]) ? ov[k] : plan[k])
  const stageIdx = Math.max(0, STAGE_ORDER.indexOf(order.stage))
  const closed = order.status === 'completed'
  const startedOn = isDate(order.production_started_on) ? order.production_started_on : null
  const started = Boolean(startedOn) || depositPaid || ['deposit_paid', 'paid', 'confirmed', 'completed'].includes(order.status) || stageIdx >= 2
  const done = {
    measurements_by: measurementsDone || started,
    start_by: started,
    first_fitting: closed || stageIdx >= 4,
    final_fitting: closed || stageIdx >= 5,
    ready: closed || stageIdx >= 6,
    event: daysBetween(eventDate, today) > 0,
  }
  const milestones = ORDER.map((key) => {
    const d = date(key), left = daysBetween(today, d)
    let state = 'upcoming'
    if (done[key]) state = 'done'
    else if (key === 'event') state = left < 0 ? 'done' : left <= c.soon_days ? 'soon' : 'upcoming'
    else if (left < 0) state = 'late'
    else if (left <= c.soon_days) state = 'soon'
    return { key, label: LABELS[key][0], note: LABELS[key][1], date: d, daysLeft: left, state, overridden: isDate(ov[key]) }
  })

  const toEvent = daysBetween(today, eventDate)
  const toReady = daysBetween(today, date('ready'))
  const toStart = daysBetween(today, date('start_by'))
  let status, headline, action = null

  if (toEvent < 0) { status = 'past'; headline = 'Your event has passed. We hope it was magical.' }
  else if (closed) { status = 'on_track'; headline = 'Your piece is finished and delivered. Enjoy your day!' }
  else if (!started) {
    if (toStart >= 7) { status = 'on_track'; headline = `${plural(toEvent, 'day')} to go. Book by ${nice(date('start_by'))} to stay comfortably on schedule.`; action = 'book' }
    else if (toStart >= 0) { status = 'tight'; headline = `${plural(toEvent, 'day')} to go. Book within ${plural(toStart, 'day')} (by ${nice(date('start_by'))}) to keep your normal timeline.`; action = 'book' }
    else if (toReady >= c.rush_min_days) { status = 'at_risk'; headline = `${plural(toEvent, 'day')} to go. The normal timeline has passed, so this would need rush production. Please contact the studio today.`; action = 'rush' }
    else { status = 'impossible'; headline = `${plural(toEvent, 'day')} to go. That is too soon for a new custom piece. Please speak to the studio about ready-to-wear or a simpler design.`; action = 'call' }
  } else {
    // Production has begun: compare where the piece is with where it should be.
    const from = startedOn || date('start_by'), span = Math.max(1, daysBetween(from, date('ready')))
    const expected = Math.min(1, Math.max(0, daysBetween(from, today) / span)), actual = stageIdx / (STAGE_ORDER.length - 1)
    const lag = expected - actual
    if (stageIdx >= 6) { status = 'on_track'; headline = 'Your piece is ready. Collect it before your event.' }
    else if (toReady < 0) { status = 'at_risk'; headline = `Your piece should be ready by now. We’ll be in touch about the plan for your ${plural(toEvent, 'day')} to go.` }
    else if (lag > 0.25) { status = 'at_risk'; headline = `${plural(toEvent, 'day')} to go and the piece is behind plan. The studio is on it.` }
    else if (lag > 0.12) { status = 'tight'; headline = `${plural(toEvent, 'day')} to go. A little behind plan, but recoverable.` }
    else { status = 'on_track'; headline = `${plural(toEvent, 'day')} to go and everything is on track.` }
  }
  const next = milestones.find((m) => m.state !== 'done' && m.key !== 'event') || null
  return { milestones, status, headline, action, daysToEvent: toEvent, next, plan: { lead: plan.lead, buffer: plan.buffer }, started }
}

// Used by the estimator: does the time available fit a normal build, need a rush, or is it too soon?
export function feasibility({ eventDate, neededBy, today, occasion, config }) {
  const target = isDate(eventDate) ? eventDate : isDate(neededBy) ? neededBy : null
  if (!target || !isDate(today)) return { known: false }
  const c = cfgOf(config)
  const buffer = isDate(eventDate) ? bufferDaysFor(occasion, c) : 0
  const available = daysBetween(today, target) - buffer
  const lead = leadDaysFor(occasion, c)
  return { known: true, target, available, lead, rush: available < lead && available >= c.rush_min_days, tooSoon: available < c.rush_min_days, startBy: addDays(target, -(buffer + lead)) }
}

export function cleanConfig(v = {}) {
  const n = (x, lo, hi, d) => { const k = Number(x); return Number.isFinite(k) ? Math.round(Math.min(hi, Math.max(lo, k))) : d }
  const out = {}
  const tbl = (t, d) => { const o = {}; for (const [k, x] of Object.entries(t && typeof t === 'object' ? t : {}).slice(0, 20)) { const key = String(k).trim().slice(0, 40); if (key) o[key] = n(x, 0, 400, d) } if (!('standard' in o)) o.standard = d; return o }
  if ('lead_days' in v) out.lead_days = tbl(v.lead_days, 28)
  if ('buffer_days' in v) out.buffer_days = tbl(v.buffer_days, 3)
  for (const [k, lo, hi, d] of [['alteration_days', 0, 30, 4], ['fitting_gap_days', 3, 60, 14], ['measure_days_before_start', 0, 30, 3], ['rush_min_days', 1, 120, 14], ['soon_days', 0, 14, 3]]) if (k in v) out[k] = n(v[k], lo, hi, d)
  return out
}
