// Digital measurement requests: the client measures themselves from a link. PURE.
// Everything is stored in centimetres (rule 7); inches are only what the client types.
export const DEFAULT_FIELDS = [
  { key: 'Head', group: 'Upper body' }, { key: 'Neck', group: 'Upper body' }, { key: 'Shoulder', group: 'Upper body' }, { key: 'Bust', group: 'Upper body' }, { key: 'Underbust', group: 'Upper body' },
  { key: 'Waist', group: 'Torso' }, { key: 'High hip', group: 'Torso' }, { key: 'Hips', label: 'Full hip', group: 'Torso' },
  { key: 'Thigh', group: 'Lower body' }, { key: 'Knee', group: 'Lower body' }, { key: 'Ankle', group: 'Lower body' },
  { key: 'Arm', label: 'Bicep', group: 'Arms' }, { key: 'Wrist', group: 'Arms' }, { key: 'Sleeve length', group: 'Arms' },
  { key: 'Back length', group: 'Lengths' }, { key: 'Dress length', group: 'Lengths' }, { key: 'Inseam', group: 'Lengths' }, { key: 'Height', group: 'Lengths' },
]
export const GUIDE = {
  Head: 'Around the widest part of your head, just above the eyebrows and ears.',
  Neck: 'Around the base of your neck, where a necklace would sit. One finger of room.',
  Shoulder: 'From the edge of one shoulder bone straight across your back to the other.',
  Bust: 'Around the fullest part of your chest, tape level across your back. Snug, not tight.',
  Underbust: 'Around your ribcage, directly under your bust.',
  Waist: 'Around your natural waist, the narrowest part of your middle. Breathe out normally.',
  'High hip': 'Around the top of your hip bones, about 10 cm below your waist.',
  Hips: 'Around the fullest part of your hips and seat, feet together.',
  Thigh: 'Around the fullest part of your upper thigh.',
  Knee: 'Around your knee, standing straight.',
  Ankle: 'Around the narrowest part of your ankle.',
  Arm: 'Around the fullest part of your upper arm, relaxed.',
  Wrist: 'Around your wrist bone.',
  'Sleeve length': 'From the shoulder edge, over a slightly bent elbow, down to your wrist bone.',
  'Back length': 'From the bone at the base of your neck down to your natural waist.',
  'Dress length': 'From the top of your shoulder, beside the neck, down to where you want the hem to fall. Wear the shoes you will wear.',
  Inseam: 'From the top of your inner thigh straight down to your ankle bone.',
  Height: 'Standing against a wall without shoes, from the floor to the top of your head.',
}
// Plausible adult ranges in cm. Outside these, the client almost certainly picked the wrong unit or slipped a digit.
export const PLAUSIBLE_CM = {
  Head: [45, 70], Neck: [25, 60], Shoulder: [28, 60], Bust: [60, 170], Underbust: [55, 150], Waist: [45, 170], 'High hip': [60, 180], Hips: [70, 200],
  Thigh: [35, 110], Knee: [25, 65], Ankle: [15, 45], Arm: [15, 65], Wrist: [10, 28], 'Sleeve length': [35, 85], 'Back length': [28, 65], 'Dress length': [50, 200], Inseam: [50, 115], Height: [120, 215],
}
export const CORE = ['Bust', 'Waist', 'Hips', 'Height']
const ANY = [2, 400]

export const toCm = (v, unit) => (unit === 'in' ? v * 2.54 : v)
export const round1 = (n) => Math.round(n * 10) / 10
export const fieldsOf = (custom) => (Array.isArray(custom) && custom.some((f) => f?.key) ? custom.filter((f) => f?.key) : DEFAULT_FIELDS)
export const labelOf = (f) => f.label || f.key

// Parse "34", "34.5", "34,5" or "1 234" — never guess at anything else.
export function parseNum(raw) {
  if (raw === '' || raw == null) return null
  const s = String(raw).trim().replace(/\s+/g, '').replace(',', '.')
  return /^\d{1,3}(\.\d{1,2})?$/.test(s) ? Number(s) : NaN
}

export function cleanSelfMeasurements(values, unit, fields) {
  const u = unit === 'cm' ? 'cm' : 'in', list = fieldsOf(fields), out = {}, errors = [], warnings = []
  const src = values && typeof values === 'object' ? values : {}
  for (const f of list) {
    const n = parseNum(src[f.key])
    if (n === null) continue
    if (Number.isNaN(n)) { errors.push({ key: f.key, error: `${labelOf(f)}: please enter a number like 34 or 34.5.` }); continue }
    const cm = round1(toCm(n, u)), [lo, hi] = PLAUSIBLE_CM[f.key] || ANY
    if (cm < lo || cm > hi) { errors.push({ key: f.key, error: `${labelOf(f)} of ${n} ${u} looks ${cm < lo ? 'too small' : 'too large'}. Please check the number${u === 'in' ? ' (this form is in inches)' : ' (this form is in centimetres)'}.` }); continue }
    out[f.key] = cm
  }
  const has = (k) => k in out
  const missingCore = CORE.filter((k) => list.some((f) => f.key === k) && !has(k))
  if (missingCore.length) errors.push({ key: null, error: `Please add at least ${missingCore.join(', ')}.` })
  // Gentle cross-checks: not errors, but worth a second look at the fitting.
  const chk = (a, op, b, msg) => { if (has(a) && has(b) && (op === '>=' ? out[a] >= out[b] : out[a] > out[b])) warnings.push(msg) }
  chk('Waist', '>=', 'Hips', 'Waist is as large as or larger than hips')
  chk('Underbust', '>=', 'Bust', 'Underbust is as large as or larger than bust')
  chk('Wrist', '>', 'Arm', 'Wrist is larger than bicep')
  chk('Knee', '>', 'Thigh', 'Knee is larger than thigh')
  chk('Ankle', '>', 'Knee', 'Ankle is larger than knee')
  return { ok: errors.length === 0, values: out, errors, warnings, unit: u }
}

export const REQUEST_STATUSES = ['pending', 'submitted', 'cancelled', 'expired']
export const requestState = (r, nowMs = Date.now()) => (r.status === 'pending' && r.expires_at && Date.parse(r.expires_at) < nowMs ? 'expired' : r.status)
