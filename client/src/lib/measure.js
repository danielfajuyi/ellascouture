// Measurements are ALWAYS stored in centimetres. Units are only a display choice.
export const CM_PER_IN = 2.54
export const toDisplay = (cm, unit) => { const n = Number(cm); if (!n && n !== 0) return ''; if (cm === '' || cm == null) return ''; return unit === 'in' ? Math.round((n / CM_PER_IN) * 10) / 10 : Math.round(n * 10) / 10 }
export const toCm = (v, unit) => { if (v === '' || v == null || Number.isNaN(Number(v))) return ''; return unit === 'in' ? Math.round(Number(v) * CM_PER_IN * 100) / 100 : Number(v) }
export const showVal = (cm, unit) => { const v = toDisplay(cm, unit); return v === '' ? '' : String(v) }
export const unitLabel = (u) => (u === 'in' ? 'in' : 'cm')
export const filled = (values = {}) => Object.entries(values).filter(([, v]) => v !== '' && v != null && Number(v) > 0)
export function diff(cur = {}, prev = {}) {
  const out = {}
  for (const [k, v] of Object.entries(cur)) if (prev[k] && v) out[k] = Math.round((Number(v) - Number(prev[k])) * 10) / 10
  return out
}
