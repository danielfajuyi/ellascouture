// Price estimator: silhouette + fabric + occasion (+ sleeves, add-ons, pieces, rush) -> a RANGE, never a binding price.
// PURE: the studio's prices are passed in (Settings > Quotes). The server is the only place that computes it.
import { feasibility } from './timelineCore.js'

// PLACEHOLDER numbers so the screens work. The owner must review these before turning the estimator on (it ships switched off).
export const DEFAULT_ESTIMATOR = {
  enabled: false,
  silhouettes: { 'A-line': 180000, Mermaid: 220000, 'Ball gown': 280000, Sheath: 150000, 'Not sure yet': 200000 },
  fabrics: { Lace: 1.25, Satin: 1, Silk: 1.4, Crepe: 0.95, Tulle: 1.1, 'Not sure yet': 1.1 },
  occasions: { Bridal: 1.5, 'Traditional / engagement': 1.2, 'Wedding guest': 1, Corporate: 0.85, Prom: 1, Other: 1 },
  sleeves: { Long: 15000, 'Three-quarter': 10000, Short: 5000, Sleeveless: 0, 'Not sure yet': 8000 },
  addons: [
    { key: 'train', label: 'Train', price: 40000 },
    { key: 'beading', label: 'Hand beading', price: 60000 },
    { key: 'lining', label: 'Premium lining', price: 25000 },
    { key: 'corset', label: 'Corset back', price: 30000 },
  ],
  extra_piece_pct: 80,   // each extra piece costs this % of the first
  rush_pct: 25,          // rush surcharge when the normal build time does not fit
  spread_pct: 12,        // the range is mid ± this %
  round_to: 5000,
  valid_days: 14,
  reviewed: false,       // the owner ticks this once the numbers are real
}

const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
const roundTo = (n, step, dir = 'nearest') => { const s = Math.max(1, step); const f = dir === 'down' ? Math.floor : dir === 'up' ? Math.ceil : Math.round; return f(n / s) * s }
export const cfgOf = (c) => ({ ...DEFAULT_ESTIMATOR, ...(c || {}) })

export function cleanInputs(raw = {}, cfg) {
  const c = cfgOf(cfg)
  const pickKey = (v, table) => (v in table ? v : null)
  const silhouette = pickKey(raw.silhouette, c.silhouettes), fabric = pickKey(raw.fabric, c.fabrics), occasion = pickKey(raw.occasion, c.occasions), sleeve = pickKey(raw.sleeve, c.sleeves)
  const known = new Set(c.addons.map((a) => a.key))
  return {
    silhouette, fabric, occasion, sleeve,
    addons: [...new Set((Array.isArray(raw.addons) ? raw.addons : []).filter((k) => known.has(k)))],
    pieces: Math.min(6, Math.max(1, Math.round(num(raw.pieces, 1)))),
    event_date: /^\d{4}-\d{2}-\d{2}$/.test(raw.event_date || '') ? raw.event_date : null,
    event_name: String(raw.event_name || '').trim().slice(0, 80) || null,
    needed_by: /^\d{4}-\d{2}-\d{2}$/.test(raw.needed_by || '') ? raw.needed_by : null,
    notes: String(raw.notes || '').trim().slice(0, 1500) || null,
  }
}

export function estimate(rawInputs, { config, timeline, today, depositPct = 50 } = {}) {
  const c = cfgOf(config)
  const i = cleanInputs(rawInputs, c)
  if (!i.silhouette || !i.fabric || !i.occasion || !i.sleeve) return { ok: false, error: 'Choose a silhouette, fabric, occasion and sleeve to see an estimate.' }
  const lines = []
  const base = num(c.silhouettes[i.silhouette]), fm = num(c.fabrics[i.fabric], 1), om = num(c.occasions[i.occasion], 1)
  const core = Math.round(base * fm * om)
  lines.push({ label: `${i.silhouette} · ${i.fabric}${om !== 1 ? ` · ${i.occasion}` : ''}`, amount: core })
  const sleeve = num(c.sleeves[i.sleeve])
  if (sleeve) lines.push({ label: `${i.sleeve} sleeves`, amount: sleeve })
  for (const a of c.addons) if (i.addons.includes(a.key)) lines.push({ label: a.label, amount: num(a.price) })
  const one = lines.reduce((s, l) => s + l.amount, 0)
  let subtotal = one
  if (i.pieces > 1) { const extra = Math.round(one * (num(c.extra_piece_pct, 100) / 100)) * (i.pieces - 1); subtotal += extra; lines.push({ label: `${i.pieces - 1} extra piece${i.pieces > 2 ? 's' : ''}`, amount: extra }) }
  const f = feasibility({ eventDate: i.event_date, neededBy: i.needed_by, today, occasion: i.occasion, config: timeline })
  let rush = false
  if (f.known && f.rush) { rush = true; const r = Math.round(subtotal * (num(c.rush_pct) / 100)); subtotal += r; lines.push({ label: 'Rush production', amount: r }) }
  const spread = Math.max(0, num(c.spread_pct)) / 100
  const low = roundTo(subtotal * (1 - spread), c.round_to, 'down'), high = roundTo(subtotal * (1 + spread), c.round_to, 'up')
  return { ok: true, low, high, mid: subtotal, lines, rush, tooSoon: Boolean(f.known && f.tooSoon), startBy: f.known ? f.startBy : null, leadDays: f.known ? f.lead : null, depositPct: num(depositPct, 50), validDays: num(c.valid_days, 14), inputs: i }
}

// Which choices the public form may show (no prices leave the server).
export const publicOptions = (cfg, depositPct = 50) => {
  const c = cfgOf(cfg)
  return { enabled: Boolean(c.enabled && c.reviewed), silhouettes: Object.keys(c.silhouettes), fabrics: Object.keys(c.fabrics), occasions: Object.keys(c.occasions), sleeves: Object.keys(c.sleeves), addons: c.addons.map(({ key, label }) => ({ key, label })), deposit_pct: num(depositPct, 50) }
}

// Clean what the owner saves in Settings so a typo can never break every estimate.
const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }
const table = (t, lo, hi, d) => { const out = {}; for (const [k, v] of Object.entries(t && typeof t === 'object' ? t : {}).slice(0, 30)) { const key = String(k).trim().slice(0, 40); if (key) out[key] = clamp(v, lo, hi, d) } return out }
export function cleanConfig(v = {}) {
  const out = {}
  if ('enabled' in v) out.enabled = v.enabled === true
  if ('reviewed' in v) out.reviewed = v.reviewed === true
  if ('silhouettes' in v) out.silhouettes = table(v.silhouettes, 0, 1e8, 0)
  if ('fabrics' in v) out.fabrics = table(v.fabrics, 0.1, 5, 1)
  if ('occasions' in v) out.occasions = table(v.occasions, 0.1, 5, 1)
  if ('sleeves' in v) out.sleeves = table(v.sleeves, 0, 1e7, 0)
  if ('addons' in v) out.addons = (Array.isArray(v.addons) ? v.addons : []).slice(0, 12).map((a) => ({ key: String(a?.key || a?.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30), label: String(a?.label || '').trim().slice(0, 40), price: clamp(a?.price, 0, 1e8, 0) })).filter((a) => a.key && a.label)
  if ('extra_piece_pct' in v) out.extra_piece_pct = clamp(v.extra_piece_pct, 10, 100, 80)
  if ('rush_pct' in v) out.rush_pct = clamp(v.rush_pct, 0, 200, 25)
  if ('spread_pct' in v) out.spread_pct = clamp(v.spread_pct, 0, 50, 12)
  if ('round_to' in v) out.round_to = clamp(v.round_to, 100, 100000, 5000)
  if ('valid_days' in v) out.valid_days = Math.round(clamp(v.valid_days, 1, 90, 14))
  return out
}
