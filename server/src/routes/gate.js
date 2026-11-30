import { Router } from 'express'
import { requireAdmin } from '../middleware/auth.js'
import { ruleFor } from '../lib/rules.js'
import { canAny } from '../lib/permissions.js'
import { auditTrail, writeAudit } from '../lib/audit.js'

// Every /api/admin request passes through here first:
//  1) must be signed in as studio staff (and have done two-step verification if it is on)
//  2) the staff member's role must be allowed to call this endpoint (see lib/rules.js)
//  3) every successful change is written to the audit log
const r = Router()
r.use(requireAdmin)
r.use(async (req, res, next) => {
  const need = ruleFor(req.method, req.path)
  const allowed = need ? canAny(req.staff, need) : req.staff === 'owner' // no rule = owners only
  if (allowed) return next()
  if (req.method !== 'GET') await writeAudit({ actor: req.profile, action: `${req.method} ${req.path}`, summary: `Blocked: ${req.staff} tried ${req.method} ${req.path}`, ip: req.ip, ok: false })
  res.status(403).json({ error: 'Your role does not allow this.', code: 'forbidden' })
})
r.use(auditTrail)
export default r
