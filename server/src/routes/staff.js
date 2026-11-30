import { Router } from 'express'
import crypto from 'node:crypto'
import { db } from '../lib/db.js'
import { wrap, must, bad } from '../lib/util.js'
import { ENV_ADMIN_ID, ROLE_LABEL, STAFF_ROLES, permsOf } from '../lib/permissions.js'
import { mfa } from '../lib/security.js'
import { signToken } from '../lib/token.js'
import { writeAudit } from '../lib/audit.js'
import { getSetting, putSetting } from '../lib/settings.js'

// Mounted at /api/admin (behind the gate). Owner-only: /staff and /audit. Any staff: /security.
const r = Router()
const tempPassword = () => crypto.randomBytes(9).toString('base64url') // 12 chars
const envOwnerConfigured = () => Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD)

async function ownerCount(excludeId = null) {
  let q = db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin').or('staff_role.is.null,staff_role.eq.owner')
  if (excludeId) q = q.neq('id', excludeId)
  const { count } = await q
  return (count || 0) + (envOwnerConfigured() ? 1 : 0)
}
const who = (req) => ({ id: req.profile.id, full_name: req.profile.full_name, staff: req.staff })

/* ======================= STAFF (owner only) ======================= */
r.get('/staff', wrap(async (_req, res) => {
  const rows = must(await db.from('profiles').select('id,full_name,email,phone,role,staff_role,last_login_at,created_at').eq('role', 'admin').order('created_at'))
  const { data: m } = await db.from('admin_mfa').select('user_id,enabled')
  const on = new Set((m || []).filter((x) => x.enabled).map((x) => x.user_id))
  const { data: team } = await db.from('team_members').select('id,name,user_id').not('user_id', 'is', null)
  const out = rows.map((p) => ({ ...p, staff: p.staff_role || 'owner', mfa: on.has(p.id), team_member: (team || []).find((t) => t.user_id === p.id)?.name || null }))
  if (envOwnerConfigured()) out.unshift({ id: ENV_ADMIN_ID, full_name: 'Studio Admin', email: process.env.ADMIN_EMAIL, role: 'admin', staff: 'owner', mfa: on.has(ENV_ADMIN_ID), env: true })
  res.json({ staff: out, roles: STAFF_ROLES.map((k) => ({ key: k, label: ROLE_LABEL[k], perms: permsOf(k) })) })
}))

// Add a team member. Creates the login, or promotes an existing customer account.
r.post('/staff', wrap(async (req, res) => {
  const { full_name, email, staff_role, password } = req.body || {}
  const name = String(full_name || '').trim(), mail = String(email || '').trim().toLowerCase()
  if (!name || !mail) return bad(res, 'Enter their name and email')
  if (!STAFF_ROLES.includes(staff_role)) return bad(res, 'Choose a role')
  if (password && String(password).length < 8) return bad(res, 'A password needs at least 8 characters')
  let id, temp = null
  const existing = await db.from('profiles').select('id,role').ilike('email', mail).maybeSingle()
  if (existing.data) {
    id = existing.data.id
    if (existing.data.role === 'admin') return bad(res, 'This person is already on the team.', 409)
  } else {
    temp = password || tempPassword()
    const { data, error } = await db.auth.admin.createUser({ email: mail, password: temp, email_confirm: true, user_metadata: { full_name: name } })
    if (error) return bad(res, /already|registered|exists/i.test(error.message) ? 'An account with this email exists but has no profile yet. Ask them to sign in once, then add them.' : error.message, 409)
    id = data.user.id
    if (password) temp = null // the owner chose it, so there is nothing to reveal
  }
  const profile = must(await db.from('profiles').upsert({ id, full_name: name, email: mail, role: 'admin', staff_role }).select().single())
  if (staff_role === 'tailor') { // link a team-member card so "assigned to Mama Kemi" works
    const t = await db.from('team_members').select('id').eq('user_id', id).maybeSingle()
    if (!t.data) await db.from('team_members').insert({ name, role: 'Tailor', email: mail, user_id: id })
  }
  res.status(201).json({ profile: { ...profile, staff: staff_role }, temp_password: temp })
}))

async function guardOwnerLoss(req, res, targetId) {
  if (targetId === req.profile.id) { bad(res, 'You cannot change your own access. Ask another owner.'); return true }
  if ((await ownerCount(targetId)) < 1) { bad(res, 'There must always be at least one owner.'); return true }
  return false
}

r.patch('/staff/:id', wrap(async (req, res) => {
  const { staff_role } = req.body || {}
  if (req.params.id === ENV_ADMIN_ID) return bad(res, 'The studio admin from the server settings is always an owner.')
  if (!STAFF_ROLES.includes(staff_role)) return bad(res, 'Choose a role')
  if (req.params.id === req.profile.id) return bad(res, 'You cannot change your own access. Ask another owner.')
  const cur = must(await db.from('profiles').select('id,full_name,role,staff_role').eq('id', req.params.id).maybeSingle())
  if (!cur || cur.role !== 'admin') return bad(res, 'Team member not found', 404)
  if ((cur.staff_role || 'owner') === 'owner' && staff_role !== 'owner' && (await guardOwnerLoss(req, res, req.params.id))) return
  const p = must(await db.from('profiles').update({ staff_role }).eq('id', req.params.id).select().single())
  if (staff_role === 'tailor') {
    const t = await db.from('team_members').select('id').eq('user_id', p.id).maybeSingle()
    if (!t.data) await db.from('team_members').insert({ name: p.full_name || 'Tailor', role: 'Tailor', user_id: p.id })
  }
  res.json({ ...p, staff: staff_role })
}))

// Removing someone turns their account back into a normal customer account. Nothing is deleted, history stays.
r.delete('/staff/:id', wrap(async (req, res) => {
  if (req.params.id === ENV_ADMIN_ID) return bad(res, 'The studio admin from the server settings cannot be removed here.')
  const cur = must(await db.from('profiles').select('id,role,staff_role').eq('id', req.params.id).maybeSingle())
  if (!cur || cur.role !== 'admin') return bad(res, 'Team member not found', 404)
  if (await guardOwnerLoss(req, res, req.params.id)) return
  must(await db.from('profiles').update({ role: 'client', staff_role: null }).eq('id', req.params.id))
  await db.from('team_members').update({ user_id: null }).eq('user_id', req.params.id)
  await mfa.disable(req.params.id)
  res.json({ ok: true })
}))

r.post('/staff/:id/mfa-reset', wrap(async (req, res) => { await mfa.disable(req.params.id); res.json({ ok: true }) }))

r.post('/staff/:id/password', wrap(async (req, res) => {
  if (req.params.id === ENV_ADMIN_ID) return bad(res, 'Change the studio admin password in the server settings.')
  const temp = tempPassword()
  const { error } = await db.auth.admin.updateUserById(req.params.id, { password: temp })
  if (error) return bad(res, error.message)
  res.json({ temp_password: temp })
}))

/* ======================= AUDIT LOG (owner only) ======================= */
r.get('/audit', wrap(async (req, res) => {
  const { actor, entity, entity_id, q, from, to, ok, before, action } = req.query
  const limit = Math.min(Number(req.query.limit) || 60, 200)
  let query = db.from('audit_log').select('*').order('id', { ascending: false }).limit(limit + 1)
  if (actor) query = query.eq('actor_id', actor)
  if (entity) query = query.eq('entity', entity)
  if (entity_id) query = query.eq('entity_id', entity_id)
  if (action) query = query.ilike('action', `${String(action).replace(/[%,()]/g, '')}%`)
  if (ok === 'false') query = query.eq('ok', false)
  if (from) query = query.gte('at', `${from}T00:00:00Z`)
  if (to) query = query.lte('at', `${to}T23:59:59Z`)
  if (before) query = query.lt('id', Number(before))
  if (q) query = query.or(`summary.ilike.%${String(q).replace(/[%,()]/g, ' ')}%,actor_name.ilike.%${String(q).replace(/[%,()]/g, ' ')}%`)
  const { data, error } = await query
  if (error) return bad(res, /audit_log/.test(error.message) ? 'Run server/supabase/migration_v5.sql in Supabase first.' : error.message)
  const rows = data || []
  res.json({ rows: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1].id : null })
}))

/* ======================= OWN SECURITY (any staff) ======================= */
r.get('/security/status', wrap(async (req, res) => {
  const [st, sec] = await Promise.all([mfa.status(req.profile.id), getSetting('security')])
  res.json({ ...st, required: Boolean(sec.require_2fa) })
}))
r.post('/security/mfa/start', wrap(async (req, res) => {
  const out = await mfa.start(req.profile.id, req.profile.email || req.profile.full_name || 'studio')
  res.json(out)
}))
r.post('/security/mfa/confirm', wrap(async (req, res) => {
  const out = await mfa.confirm(req.profile.id, req.body?.code)
  await writeAudit({ actor: who(req), action: 'security.mfa_enabled', entity: 'staff', entityId: req.profile.id, summary: 'Turned on two-step verification', ip: req.ip })
  // Switch this session to one that carries proof of the code, so the person is not signed out the moment 2FA turns on.
  const hours = Number(process.env.MFA_SESSION_HOURS || 72)
  const token = signToken({ id: req.profile.id, email: req.profile.email, full_name: req.profile.full_name, role: 'admin', mfa: true }, hours * 3600)
  res.json({ ...out, token })
}))
r.post('/security/mfa/backup-codes', wrap(async (req, res) => {
  const out = await mfa.regenerateBackup(req.profile.id)
  await writeAudit({ actor: who(req), action: 'security.backup_codes', entity: 'staff', entityId: req.profile.id, summary: 'Made new backup codes', ip: req.ip })
  res.json(out)
}))
// Turning 2FA off needs a current code, so a stolen open session cannot remove it.
r.post('/security/mfa/disable', wrap(async (req, res) => {
  const sec = await getSetting('security')
  if (sec.require_2fa && req.staff !== 'owner') return bad(res, 'Two-step verification is required by the studio.', 403)
  await mfa.verify(req.profile.id, req.body?.code)
  await mfa.disable(req.profile.id)
  await writeAudit({ actor: who(req), action: 'security.mfa_disabled', entity: 'staff', entityId: req.profile.id, summary: 'Turned off two-step verification', ip: req.ip })
  res.json({ ok: true })
}))
// House rule (owner): everyone on the team must use two-step verification. Owner must have it on first.
r.put('/security/policy', wrap(async (req, res) => {
  if (req.staff !== 'owner') return bad(res, 'Only an owner can change this.', 403)
  const on = Boolean(req.body?.require_2fa)
  if (on && !(await mfa.isEnabled(req.profile.id))) return bad(res, 'Turn on two-step verification for yourself first.')
  const out = await putSetting('security', { require_2fa: on })
  await writeAudit({ actor: who(req), action: 'security.policy', entity: 'settings', entityId: 'security', summary: on ? 'Made two-step verification required for everyone' : 'Stopped requiring two-step verification', ip: req.ip })
  res.json(out)
}))

export default r
