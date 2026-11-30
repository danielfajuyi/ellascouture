import { classify, pickBefore, redact, summarize } from './auditCore.js'

// Records every successful change made through the admin API, with the previous values.
// The entry is written BEFORE the response is released: on Vercel a function can be frozen the moment it responds.
export function makeAuditTrail({ write, snapshot }) {
  return function auditTrail(req, res, next) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
    const info = classify(req.method, req.path)
    if (info.skip) return next()
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    Promise.resolve(info.table && info.id && req.method !== 'POST' ? snapshot(info.table, info.id, info.entity) : null)
      .catch(() => null) // a failed snapshot must never block the real request
      .then((before) => {
        let done = false
        const end = res.end.bind(res)
        res.end = (...args) => {
          if (done) return end(...args)
          done = true
          if (res.statusCode >= 400) { end(...args); return res }
          Promise.resolve().then(() => write({
            actor: req.profile, action: info.action, entity: info.entity, entityId: info.id || null,
            summary: summarize({ method: req.method, path: req.path, entity: info.entity, before, body }),
            before: pickBefore(before, body, req.method), after: req.method === 'DELETE' ? null : redact(body), ip: req.ip, ok: true,
          })).catch((e) => console.warn('Audit entry not written:', e.message)).finally(() => end(...args)) // a logging failure must never block or crash the real request
          return res
        }
        next()
      })
  }
}
