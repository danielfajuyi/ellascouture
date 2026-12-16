// Sending push notifications (database + network side). Everything here is best-effort: a failed push must never break the real action.
import { db } from './db.js'
import { canAny, staffRoleOf } from './permissions.js'
import { encryptPayload, vapidAuthorization, buildPayload, isAllowedEndpoint, shouldDrop } from './pushCore.js'

export const pushEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY || ''

async function sendOne(sub, payload) {
  if (!isAllowedEndpoint(sub.endpoint)) return { status: 404 } // treated as gone
  const headers = { Authorization: vapidAuthorization({ endpoint: sub.endpoint, publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY, subject: process.env.VAPID_SUBJECT || 'mailto:hello@ellascouture.com' }), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' }
  const res = await fetch(sub.endpoint, { method: 'POST', headers, body: encryptPayload(payload, sub), signal: AbortSignal.timeout(4000) })
  return { status: res.status }
}

export async function pushToUser(userId, { title, body, url, tag }) {
  if (!userId || !pushEnabled()) return { sent: 0 }
  try {
    const { data: subs } = await db.from('push_subscriptions').select('id,endpoint,p256dh,auth,failures').eq('user_id', userId).limit(10)
    if (!subs?.length) return { sent: 0 }
    const payload = buildPayload({ title, body, url, tag })
    const out = await Promise.allSettled(subs.map((s) => sendOne(s, payload)))
    let sent = 0
    for (let i = 0; i < subs.length; i++) {
      const r = out[i], s = subs[i], status = r.status === 'fulfilled' ? r.value.status : 0
      if (status >= 200 && status < 300) { sent++; await db.from('push_subscriptions').update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq('id', s.id) }
      else if (shouldDrop(status)) await db.from('push_subscriptions').delete().eq('id', s.id) // the person revoked it or uninstalled
      else if ((s.failures || 0) >= 9) await db.from('push_subscriptions').delete().eq('id', s.id)
      else await db.from('push_subscriptions').update({ failures: (s.failures || 0) + 1 }).eq('id', s.id)
    }
    return { sent }
  } catch { return { sent: 0 } }
}

// Tell every owner / front-desk person whose role may handle this kind of thing.
export async function pushToStaff(perm, message, { exceptUserId } = {}) {
  if (!pushEnabled()) return { sent: 0 }
  try {
    const { data } = await db.from('profiles').select('id,role,staff_role').eq('role', 'admin').limit(50)
    const ids = (data || []).filter((p) => p.id !== exceptUserId && canAny(staffRoleOf(p), [perm])).map((p) => p.id)
    const r = await Promise.all(ids.map((id) => pushToUser(id, message)))
    return { sent: r.reduce((s, x) => s + x.sent, 0) }
  } catch { return { sent: 0 } }
}
