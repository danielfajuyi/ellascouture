// Deposit + cancellation policy. PURE. The same structured values produce (a) the clause printed in the contract
// and (b) the refund the studio is SUGGESTED when an order is cancelled, so the two can never disagree.
export const DEFAULT_POLICY = {
  deposit_pct: 50,
  deposit_refundable: false,
  cooling_off_hours: 48,                   // full refund if the client cancels this soon after agreeing, before work starts
  by_stage: { Consultation: 90, 'Fabric sourcing': 50, 'Pattern drafting': 25, Sewing: 0, 'Fitting phase': 0, Finishing: 0, Ready: 0 }, // % of the non-deposit payments refunded
  balance_due_days_before_event: 7,
}
const STAGES = Object.keys(DEFAULT_POLICY.by_stage)
const num = (v, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
export const policyOf = (p) => ({ ...DEFAULT_POLICY, ...(p || {}), by_stage: { ...DEFAULT_POLICY.by_stage, ...(p?.by_stage || {}) } })
const money = (n) => `₦${Math.round(Number(n || 0)).toLocaleString('en-NG')}`

export const depositFor = (total, policy) => Math.min(Math.round(num(total)), Math.ceil((num(total) * policyOf(policy).deposit_pct) / 100 / 100) * 100)

// Suggested refund. The studio always decides; this is a starting point with its reasoning written out.
export function refundDue({ paid = 0, total = 0, stage = 'Consultation', agreedAt = null, now = Date.now(), cancelledBy = 'client', policy } = {}) {
  const p = policyOf(policy), paidN = Math.max(0, num(paid))
  if (!paidN) return { amount: 0, percent: 0, reason: 'Nothing has been paid, so there is nothing to refund.' }
  if (cancelledBy === 'studio') return { amount: Math.round(paidN), percent: 100, reason: 'The studio is cancelling, so everything paid is returned.' }
  const idx = STAGES.indexOf(stage)
  const hours = agreedAt ? (num(now) - Date.parse(agreedAt)) / 3_600_000 : Infinity
  if (agreedAt && hours >= 0 && hours <= num(p.cooling_off_hours) && idx <= 0) return { amount: Math.round(paidN), percent: 100, reason: `Cancelled within the ${num(p.cooling_off_hours)}-hour cooling-off period before work began.` }
  const depositAmt = Math.min(paidN, depositFor(total, p))
  const base = p.deposit_refundable ? paidN : Math.max(0, paidN - depositAmt)
  const pct = Math.min(100, Math.max(0, num(p.by_stage[stage], 0)))
  const amount = Math.floor((base * pct) / 100)
  const kept = Math.round(paidN - amount)
  return { amount, percent: pct, reason: `At “${stage}” the policy refunds ${pct}% of ${p.deposit_refundable ? 'what was paid' : 'payments beyond the deposit'}${p.deposit_refundable ? '' : ` (the ${money(depositAmt)} deposit is kept)`}. The studio keeps ${money(kept)}.` }
}

// Plain-English clause for the contract, generated from the same numbers.
export function policyText(policy) {
  const p = policyOf(policy), lines = []
  lines.push(`A deposit of ${num(p.deposit_pct)}% of the agreed price is due to secure your booking and start production.${p.deposit_refundable ? '' : ' The deposit is non-refundable once the cooling-off period has ended, because fabric and time are committed to your piece.'}`)
  lines.push(`You may cancel for a full refund within ${num(p.cooling_off_hours)} hours of signing, provided work has not begun.`)
  const tiers = STAGES.map((s) => [s, num(p.by_stage[s])])
  lines.push(`After that, if you cancel, we refund a share of payments received${p.deposit_refundable ? '' : ' beyond the deposit'}, depending on how far your piece has progressed: ${tiers.map(([s, pct]) => `${s} ${pct}%`).join(', ')}.`)
  lines.push(`The balance is due ${num(p.balance_due_days_before_event)} days before your event, and in any case before the piece is collected.`)
  lines.push('If the studio has to cancel, everything you have paid is returned in full.')
  return lines.join('\n')
}

export function cleanPolicy(v = {}) {
  const n = (x, lo, hi, d) => { const k = Number(x); return Number.isFinite(k) ? Math.min(hi, Math.max(lo, k)) : d }
  const out = {}
  if ('deposit_pct' in v) out.deposit_pct = n(v.deposit_pct, 1, 100, 50)
  if ('deposit_refundable' in v) out.deposit_refundable = v.deposit_refundable === true
  if ('cooling_off_hours' in v) out.cooling_off_hours = Math.round(n(v.cooling_off_hours, 0, 336, 48))
  if ('balance_due_days_before_event' in v) out.balance_due_days_before_event = Math.round(n(v.balance_due_days_before_event, 0, 90, 7))
  if ('by_stage' in v) out.by_stage = Object.fromEntries(STAGES.map((s) => [s, Math.round(n(v.by_stage?.[s], 0, 100, DEFAULT_POLICY.by_stage[s]))]))
  return out
}
