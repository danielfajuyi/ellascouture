// Moodboard rules: pins (images with a note) and comments, shared by the client and the studio. PURE.
export const LIMITS = { pins: 60, comments: 100, note: 300, comment: 500 }
const tidy = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)

export function cleanPin(body, { count = 0 } = {}) {
  if (count >= LIMITS.pins) return { ok: false, error: `A moodboard holds up to ${LIMITS.pins} pins. Remove one first.` }
  const url = String(body?.image_url || '').trim()
  if (!/^https:\/\/[^\s]{5,500}$/.test(url)) return { ok: false, error: 'Add a photo to pin.' }
  return { ok: true, row: { image_url: url, note: tidy(body?.note, LIMITS.note) || null } }
}
export function cleanComment(body, { count = 0 } = {}) {
  const text = tidy(body?.body, LIMITS.comment)
  if (!text) return { ok: false, error: 'Write a comment first.' }
  if (count >= LIMITS.comments) return { ok: false, error: 'This pin has a lot of comments already.' }
  return { ok: true, row: { body: text } }
}
// Anyone can remove their own pin; the owner or front desk can remove any.
export const canRemovePin = ({ userId, manager = false }, pin) => Boolean(pin) && (manager === true || pin.author_id === userId)
export const attachComments = (pins, comments) => pins.map((p) => ({ ...p, comments: comments.filter((c) => c.pin_id === p.id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))) }))
