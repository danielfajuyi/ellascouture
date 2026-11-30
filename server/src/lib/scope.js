// What a tailor may see. Pure helpers plus two small database lookups.
import { db } from './db.js'

const forbid = (msg = 'This order is not assigned to you.') => Object.assign(new Error(msg), { status: 403 })

// The names a tailor's work is filed under: their own name and any team-member profile linked to their login.
export async function myNames(req) {
  if (req._names) return req._names
  const names = new Set([req.profile?.full_name].filter(Boolean))
  try {
    const { data } = await db.from('team_members').select('name').eq('user_id', req.user.id)
    for (const t of data || []) if (t.name) names.add(t.name)
  } catch { /* table or column missing: fall back to profile name */ }
  return (req._names = [...names])
}

export async function assertOrderAccess(req, orderId) {
  if (req.staff !== 'tailor') return
  const { data } = await db.from('orders').select('assigned_to').eq('id', orderId).maybeSingle()
  if (!data || !(await myNames(req)).includes(data.assigned_to)) throw forbid()
}

export { redactOrder, TAILOR_EVENT_KINDS } from './scopeCore.js'
