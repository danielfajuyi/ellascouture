// "Order this again" and "alter this": a new request built from a finished piece, in two taps. PURE.
export const KINDS = ['repeat', 'alteration']
export const OPEN = ['requested', 'quoted', 'pending_payment']
const MONTH = 30.44 * 86_400_000
const pad = (n) => String(n).padStart(4, '0')
export const codeOf = (o) => (o?.order_no ? `ORD-${pad(o.order_no)}` : String(o?.id || '').slice(0, 8))

// existing: other orders already copied from this one { id, order_kind, status }
export function eligibility(src, userId, kind, existing = []) {
  if (!KINDS.includes(kind)) return { ok: false, status: 400, error: 'Choose repeat or alteration.' }
  if (!src || src.client_id !== userId) return { ok: false, status: 404, error: 'Order not found.' }
  if (src.status !== 'completed') return { ok: false, status: 409, error: 'You can reorder or alter a piece once it has been delivered.' }
  const dup = existing.find((o) => o.order_kind === kind && OPEN.includes(o.status))
  if (dup) return { ok: true, duplicate: dup } // a double tap returns the request already made, instead of a second one
  return { ok: true }
}

export function buildRepeatOrder(src, { kind, note = '', latestProfile = null, now = Date.now(), eventDate = null } = {}) {
  const text = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 600)
  if (kind === 'alteration' && text.length < 5) return { ok: false, error: 'Tell us what needs adjusting, in a few words.' }
  const items = (src.items || []).filter((i) => i?.name).map((i) => ({ name: i.name, qty: Number(i.qty) || 1, fabric: i.fabric || '', colour: i.colour || '', price: 0 }))
  const profileOk = latestProfile?.values && Object.keys(latestProfile.values).length
  const values = profileOk ? latestProfile.values : src.measurements && Object.keys(src.measurements).length ? src.measurements : {}
  const from = profileOk ? latestProfile.created_at : src.created_at
  const ageMonths = from ? (now - Date.parse(from)) / MONTH : null
  const stale = Object.keys(values).length > 0 && ageMonths != null && ageMonths >= 6
  const label = kind === 'alteration' ? 'Alteration' : 'Repeat order'
  return {
    ok: true, stale, ageMonths: ageMonths == null ? null : Math.floor(ageMonths),
    row: {
      client_id: src.client_id, type: src.type, product_id: src.product_id || null, stage: 'Consultation', status: 'requested', total_ngn: null,
      items, measurements: values, inspiration_urls: kind === 'repeat' ? src.inspiration_urls || [] : [], order_kind: kind, repeat_of: src.id,
      due_date: null, event_date: /^\d{4}-\d{2}-\d{2}$/.test(eventDate || '') ? eventDate : null,
      details: { ...(src.details || {}), copy_of: codeOf(src), kind, notes: [text, kind === 'repeat' && src.details?.notes ? `Original notes: ${src.details.notes}` : ''].filter(Boolean).join(' · '), measurement_source: Object.keys(values).length ? (profileOk ? 'latest saved measurements' : `measurements from ${codeOf(src)}`) : 'none on file' },
    },
    label,
    eventTitle: `${label} requested from ${codeOf(src)}`,
  }
}
