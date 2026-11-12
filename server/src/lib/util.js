export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next)

// Unwrap a Supabase result or throw a 400 with its message.
export function must({ data, error }) {
  if (error) throw Object.assign(new Error(error.message), { status: 400 })
  return data
}

export const bad = (res, msg, code = 400) => res.status(code).json({ error: msg })
export const pick = (obj = {}, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]))
