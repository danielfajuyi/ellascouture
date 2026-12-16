import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { requireAuth } from '../middleware/auth.js'
import { ready } from '../lib/schema.js'
import { validateSubscription } from '../lib/pushCore.js'
import { pushEnabled, vapidPublicKey, pushToUser } from '../lib/push.js'

const r = Router()
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 60 })
const hasTable = () => ready('push', 'push_subscriptions', 'id')

// The public half of the sending key. The browser needs it to subscribe.
r.get('/push/key', (_req, res) => { res.set('Cache-Control', 'public, max-age=300'); res.json({ enabled: pushEnabled(), key: pushEnabled() ? vapidPublicKey() : null }) })

r.post('/me/push/subscribe', requireAuth, limiter, wrap(async (req, res) => {
  if (!pushEnabled() || !(await hasTable())) return bad(res, 'Notifications are not switched on yet.', 503)
  const v = validateSubscription(req.body)
  if (!v.ok) return bad(res, v.error)
  // A phone that changes hands gets re-pointed at the new owner of the account.
  must(await db.from('push_subscriptions').upsert({ user_id: req.user.id, ...v.sub, user_agent: String(req.headers['user-agent'] || '').slice(0, 200), failures: 0 }, { onConflict: 'endpoint' }))
  const mine = must(await db.from('push_subscriptions').select('id,created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }))
  if (mine.length > 8) await db.from('push_subscriptions').delete().in('id', mine.slice(8).map((s) => s.id)) // keep it tidy: 8 devices is plenty
  res.status(201).json({ ok: true })
}))
r.post('/me/push/unsubscribe', requireAuth, limiter, wrap(async (req, res) => {
  if (await hasTable()) await db.from('push_subscriptions').delete().eq('user_id', req.user.id).eq('endpoint', String(req.body?.endpoint || ''))
  res.json({ ok: true })
}))
r.post('/me/push/test', requireAuth, limiter, wrap(async (req, res) => {
  if (!pushEnabled()) return bad(res, 'Notifications are not switched on yet.', 503)
  const out = await pushToUser(req.user.id, { title: 'Notifications are on', body: 'You will see updates about your orders here.', url: '/dashboard', tag: 'test' })
  res.json(out)
}))
export default r
