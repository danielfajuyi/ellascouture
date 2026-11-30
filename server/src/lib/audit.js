import { db } from './db.js'
import { redact } from './auditCore.js'
import { makeAuditTrail } from './auditMiddleware.js'

let warned = false
// Never throws: a problem with the log must not stop real work. (Missing table = migration_v5.sql not run.)
export async function writeAudit({ actor, action, entity = null, entityId = null, summary = null, before = null, after = null, ip = null, ok = true }) {
  try {
    const { error } = await db.from('audit_log').insert({
      actor_id: actor?.id || null, actor_name: actor?.full_name || actor?.name || null, actor_role: actor?.staff || actor?.role || null,
      action, entity, entity_id: entityId ? String(entityId) : null, summary, before, after: after ? redact(after) : null, ip, ok,
    })
    if (error && !warned) { warned = true; console.warn('Audit log not writing:', error.message) }
  } catch (e) { if (!warned) { warned = true; console.warn('Audit log not writing:', e.message) } }
}

async function snapshot(table, id, entity) {
  try {
    const col = entity === 'settings' ? 'key' : 'id'
    const { data } = await db.from(table).select('*').eq(col, id).maybeSingle()
    return data || null
  } catch { return null }
}

export const auditTrail = makeAuditTrail({ write: writeAudit, snapshot })
