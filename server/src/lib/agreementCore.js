// Agreements: who agreed to what, and when. PURE (no database) so every rule is testable.
// Quote acceptance, design sign-off and contracts all share one record. The snapshot is frozen when the agreement is
// sent: what the client agrees to is exactly what was shown, and a SHA-256 fingerprint proves it was not changed.
import crypto from 'node:crypto'
import { policyOf, policyText, depositFor } from './policyCore.js'

export const KINDS = ['quote', 'design', 'contract']
export const STATUSES = ['pending', 'agreed', 'declined', 'superseded', 'expired']
export const KIND_LABEL = { quote: 'Quote', design: 'Design sign-off', contract: 'Contract' }
const money = (n) => `₦${Math.round(Number(n || 0)).toLocaleString('en-NG')}`
const pad = (n) => String(n).padStart(4, '0')
export const codeOf = (o) => (o?.order_no ? `ORD-${pad(o.order_no)}` : String(o?.id || '').slice(0, 8))

// Stable JSON (sorted keys) so the same content always gives the same fingerprint.
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v)
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
}
export const hashSnapshot = (snap) => crypto.createHash('sha256').update(canonical(snap)).digest('hex')
export const verifyHash = (a) => Boolean(a?.snapshot) && hashSnapshot(a.snapshot) === a.snapshot_hash

const addDaysIso = (iso, n) => new Date(Date.parse(iso) + n * 86_400_000).toISOString()

export function buildQuoteSnapshot(order, { depositPct = 50, validDays = 14, now = new Date().toISOString() } = {}) {
  const total = Math.round(Number(order.total_ngn) || 0)
  const items = (order.items || []).filter((i) => i?.name).map((i) => ({ name: String(i.name), qty: Number(i.qty) || 1, price: Number(i.price) || 0, fabric: i.fabric || null, colour: i.colour || null }))
  return { kind: 'quote', order_code: codeOf(order), items, total_ngn: total, deposit_pct: depositPct, deposit_ngn: depositFor(total, { deposit_pct: depositPct }), currency: 'NGN', event_date: order.event_date || null, valid_until: addDaysIso(now, validDays).slice(0, 10), details: order.details || {} }
}
export function buildDesignSnapshot(order, images = []) {
  const d = order.details || {}
  return { kind: 'design', order_code: codeOf(order), brief: { silhouette: d.silhouette || null, fabric: d.fabric || null, sleeve: d.sleeve || null, occasion: d.occasion || null, notes: d.notes || null }, items: (order.items || []).filter((i) => i?.name).map((i) => ({ name: i.name, fabric: i.fabric || null, colour: i.colour || null })), images: [...new Set(images.filter(Boolean))].slice(0, 12), event_date: order.event_date || null }
}

export const DEFAULT_CONTRACT = {
  name: 'Bridal & couture agreement',
  body: `COUTURE AGREEMENT

Between {business} ("the Studio") and {client_name} ("the Client"), for order {order_code}.

1. THE PIECE
The Studio will design and make the following for the Client: {items}.
Fabric, silhouette and details are as approved in the Client's design sign-off. Changes after sign-off may change the price and the delivery date.

2. PRICE AND PAYMENT
The agreed price is {total}. {deposit_line}
Payments are made in Naira.

3. KEY DATES
Event date: {event_date}. The Studio will plan fittings and delivery to finish before this date. The Client agrees to attend fittings and to provide accurate measurements.

4. DEPOSIT AND CANCELLATION
{cancellation_policy}

5. CHANGES IN SIZE
Weight change or pregnancy after measurements are taken may require alterations, which may be charged separately.

6. COLLECTION
The balance must be settled before collection. Pieces not collected within 30 days of the ready date may incur storage charges.

7. AGREEMENT
By signing, the Client confirms they have read and accept this agreement. A typed name and the date and time of signing are recorded as the Client's electronic signature.`,
}

export function renderTemplate(body, vars) {
  return String(body || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])))
}
const niceDate = (s) => (s ? new Date(`${String(s).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'to be confirmed')

export function buildContractSnapshot({ template, order, client, business = 'Ella’s Couture', policy }) {
  const pol = policyOf({ ...(policy || {}), ...(template?.policy || {}) }) // the Settings policy, unless this template sets its own
  const total = Math.round(Number(order.total_ngn) || 0), deposit = depositFor(total, pol)
  const items = (order.items || []).filter((i) => i?.name).map((i) => `${i.qty > 1 ? `${i.qty} × ` : ''}${i.name}${i.fabric ? ` (${i.fabric})` : ''}`).join('; ') || 'the piece described in the order'
  const vars = {
    business, client_name: client?.full_name || 'the Client', order_code: codeOf(order), items, total: money(total),
    deposit_line: deposit > 0 ? `A deposit of ${money(deposit)} (${pol.deposit_pct}%) is due on signing; the balance of ${money(total - deposit)} is due as set out in section 4.` : '',
    event_date: niceDate(order.event_date), cancellation_policy: policyText(pol),
  }
  const text = renderTemplate(template?.body || DEFAULT_CONTRACT.body, vars)
  return { kind: 'contract', order_code: codeOf(order), title: template?.name || DEFAULT_CONTRACT.name, template_id: template?.id || null, template_version: template?.version || 1, text, total_ngn: total, deposit_ngn: deposit, event_date: order.event_date || null, policy: pol, client_name: client?.full_name || null }
}

export const CONSENT = {
  quote: 'I accept this quote and the price shown, and I understand that production starts once my deposit is paid.',
  design: 'I approve this design. I understand that changes after approval may change the price and the delivery date.',
  contract: 'I have read this agreement and I agree to it. I understand that typing my name below is my electronic signature.',
}
export const needsName = (kind) => kind === 'quote' || kind === 'contract'

const tokens = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter((t) => t.length >= 2)
export const nameMatches = (typed, expected) => { const t = new Set(tokens(typed)); const e = tokens(expected); return e.length === 0 ? t.size > 0 : e.some((x) => t.has(x)) }

// Validate a client's response. Returns { ok, error?, evidence? }.
export function validateResponse({ agreement, action, typed_name, consent, signature_image, reason, expectedName, ip = null, userAgent = null, now = new Date().toISOString() }) {
  if (!agreement) return { ok: false, status: 404, error: 'Agreement not found.' }
  if (agreement.status !== 'pending') return { ok: false, status: 409, error: agreement.status === 'agreed' ? 'You have already agreed to this. Thank you!' : 'This agreement is no longer open.' }
  if (isExpired(agreement, Date.parse(now))) return { ok: false, status: 410, error: 'This has expired. Please ask the studio to send it again.', expire: true }
  if (!['agree', 'decline', 'changes'].includes(action)) return { ok: false, status: 400, error: 'Choose what you would like to do.' }
  const base = { responded_at: now, ip, user_agent: String(userAgent || '').slice(0, 300) || null }
  if (action !== 'agree') {
    const txt = String(reason || '').replace(/\s+/g, ' ').trim().slice(0, 1000)
    if (action === 'changes' && txt.length < 3) return { ok: false, status: 400, error: 'Please tell us what you would like changed.' }
    return { ok: true, patch: { ...base, status: 'declined', decline_reason: action === 'decline' ? txt || null : null, change_request: action === 'changes' ? txt : null } }
  }
  if (consent !== true) return { ok: false, status: 400, error: 'Please tick the box to confirm.' }
  const kind = agreement.kind
  let signer = null, match = null
  if (needsName(kind)) {
    signer = String(typed_name || '').replace(/\s+/g, ' ').trim()
    if (signer.length < 3) return { ok: false, status: 400, error: 'Type your full name to sign.' }
    match = nameMatches(signer, expectedName)
    if (!match) return { ok: false, status: 400, error: `Please sign with the name on your account${expectedName ? ` (${expectedName})` : ''}. If it is different, ask the studio to update your profile first.` }
  }
  let sig = null
  if (signature_image) {
    if (typeof signature_image !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature_image)) return { ok: false, status: 400, error: 'That signature could not be read. Please draw it again, or just type your name.' }
    if (signature_image.length > 120_000) return { ok: false, status: 400, error: 'That signature is too large. Please draw it again.' }
    sig = signature_image
  }
  return { ok: true, patch: { ...base, status: 'agreed', signer_name: signer, signature_image: sig, consent_text: CONSENT[kind], name_match: match } }
}

export const isExpired = (a, nowMs = Date.now()) => a?.status === 'pending' && Boolean(a.expires_at) && Date.parse(a.expires_at) < nowMs
export const TRANSITIONS = { pending: ['agreed', 'declined', 'expired', 'superseded'], agreed: [], declined: [], expired: [], superseded: [] }
export const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to)

// Has the order changed since the client agreed?
export function changedSince(agreement, order) {
  if (!agreement || agreement.status !== 'agreed') return null
  const s = agreement.snapshot || {}
  if (agreement.kind === 'quote') {
    const now = Math.round(Number(order.total_ngn) || 0)
    return now !== Number(s.total_ngn) ? { field: 'price', was: s.total_ngn, now } : null
  }
  if (agreement.kind === 'contract') {
    const now = Math.round(Number(order.total_ngn) || 0)
    return now !== Number(s.total_ngn) ? { field: 'price', was: s.total_ngn, now } : (order.event_date || null) !== (s.event_date || null) ? { field: 'event_date', was: s.event_date, now: order.event_date || null } : null
  }
  return null
}

// Bridal-style orders need a signed contract before production starts. Owners may override with a reason.
export function contractGate(order, agreements = [], { override = false, reason = '' } = {}) {
  if (!order?.requires_contract) return { ok: true }
  const signed = agreements.some((a) => a.kind === 'contract' && a.status === 'agreed')
  if (signed) return { ok: true }
  if (override && String(reason).trim().length >= 5) return { ok: true, overridden: true }
  return { ok: false, error: 'This order needs a signed contract before production starts. Send the contract from the order’s Agreements tab. (An owner can override with a reason.)' }
}

// What a "pending" agreement should say in a nudge.
export const WHAT = { quote: 'quote', design: 'design', contract: 'contract' }
export const newExpiry = (now, days = 14) => addDaysIso(now, days)

// Evidence for an agreement the studio records for a client who agreed in person or on paper (walk-in customers have no login).
// Clearly labelled so nobody mistakes it for a click-to-sign: the studio vouches for it.
export function offlineEvidence({ method = 'in_person', note = '', staffName = 'Studio', signerName = '', kind, now = new Date().toISOString() }) {
  const how = method === 'paper' ? 'on a signed paper copy' : 'in person at the studio'
  const text = `Recorded by ${staffName || 'the studio'}: the client agreed ${how}.${String(note || '').trim() ? ` Note: ${String(note).trim().slice(0, 300)}` : ''}`
  return { status: 'agreed', responded_at: now, signer_name: needsName(kind) ? String(signerName || '').trim().slice(0, 120) || null : null, consent_text: text, name_match: null, ip: null, user_agent: null }
}
