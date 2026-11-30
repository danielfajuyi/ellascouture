// Pure helpers for what a tailor may see (no database, so they can be tested).
// Tailors do not see prices, payments or customer contact details.
export function redactOrder(o) {
  if (!o) return o
  const { total_ngn, paid_ngn, share_token, internal_notes, ...rest } = o
  return {
    ...rest,
    items: (rest.items || []).map(({ price, ...i }) => i),
    profiles: o.profiles ? { full_name: o.profiles.full_name } : o.profiles,
  }
}
export const TAILOR_EVENT_KINDS = ['stage', 'media', 'note']
