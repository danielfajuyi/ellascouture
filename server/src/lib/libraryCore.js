// Pattern & design library: reusable notes, sketches and swatches. PURE.
export const KINDS = ['pattern', 'sketch', 'swatch', 'note']
export const KIND_LABEL = { pattern: 'Pattern', sketch: 'Sketch', swatch: 'Swatch', note: 'Note' }
const tidy = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)

export const normalizeTags = (t) => {
  const arr = Array.isArray(t) ? t : String(t || '').split(',')
  return [...new Set(arr.map((x) => String(x).toLowerCase().replace(/[^a-z0-9 \-/]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24)).filter(Boolean))].slice(0, 12)
}
export function cleanItem(b = {}, { partial = false } = {}) {
  const out = {}
  if (!partial || 'title' in b) { out.title = tidy(b.title, 80); if (!out.title) return { ok: false, error: 'Give it a title.' } }
  if (!partial || 'kind' in b) { out.kind = KINDS.includes(b.kind) ? b.kind : partial ? undefined : 'pattern'; if (out.kind === undefined) { delete out.kind; return { ok: false, error: 'Unknown type.' } } }
  if (!partial || 'tags' in b) out.tags = normalizeTags(b.tags)
  if (!partial || 'fabric' in b) out.fabric = tidy(b.fabric, 60) || null
  if (!partial || 'notes' in b) out.notes = String(b.notes || '').trim().slice(0, 4000) || null
  if (!partial || 'images' in b) out.images = [...new Set((Array.isArray(b.images) ? b.images : []).filter((u) => typeof u === 'string' && /^https:\/\/[^\s]{5,500}$/.test(u)))].slice(0, 12)
  if ('archived' in b) out.archived = b.archived === true
  return { ok: true, row: out }
}
// Search: every word must appear in the title, notes, fabric or a tag; filters narrow further.
export function filterLibrary(items, { q = '', kind = '', tags = [], archived = false } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean), want = normalizeTags(tags)
  return items.filter((it) => {
    if (Boolean(it.archived) !== Boolean(archived)) return false
    if (kind && it.kind !== kind) return false
    if (want.length && !want.every((t) => (it.tags || []).includes(t))) return false
    const hay = [it.title, it.notes, it.fabric, ...(it.tags || [])].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
// What an order's details suggest looking for.
export const tagsFromOrder = (o) => normalizeTags([o?.details?.silhouette, o?.details?.fabric, o?.details?.sleeve, o?.details?.occasion].filter((x) => x && !/not sure/i.test(x)))
export function suggestFor(order, items, limit = 5) {
  const want = tagsFromOrder(order), fabric = String(order?.details?.fabric || '').toLowerCase()
  return items.filter((i) => !i.archived).map((i) => ({ i, score: want.filter((t) => (i.tags || []).includes(t)).length * 2 + (fabric && String(i.fabric || '').toLowerCase() === fabric ? 1 : 0) }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score || String(b.i.created_at).localeCompare(String(a.i.created_at))).slice(0, limit).map((x) => x.i)
}
export function fromOrder(order, { title, kind = 'pattern', images = [] } = {}) {
  const tags = tagsFromOrder(order), code = order?.order_no ? `ORD-${String(order.order_no).padStart(4, '0')}` : ''
  return cleanItem({ title: title || [order?.details?.silhouette, order?.details?.occasion === 'Bridal' ? 'bridal gown' : 'piece'].filter(Boolean).join(' ') || `Design ${code}`, kind, tags, fabric: order?.details?.fabric, notes: [order?.details?.notes, code ? `From ${code}` : ''].filter(Boolean).join('\n'), images: [...(order?.inspiration_urls || []), ...images] })
}
