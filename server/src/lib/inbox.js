import { db } from './db.js'
import { pushToUser } from './push.js'

// Timeline + in-app notifications. These never throw: a missing table must not block the real action.
export async function addEvent(orderId, { kind = 'note', title, detail = null, actor = null }) {
  try { await db.from('order_events').insert({ order_id: orderId, kind, title, detail, actor }) } catch { /* ignore */ }
}
export async function tell(userId, { title, body = null, link = null, kind = 'info' }) {
  if (!userId) return
  try { await db.from('notifications').insert({ user_id: userId, title, body, link, kind }) } catch { /* ignore */ }
  // The same message also reaches their phone if they turned notifications on (awaited: a serverless function can freeze right after it responds).
  await pushToUser(userId, { title, body, url: link || '/dashboard' })
}
