import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ruleFor } from '../src/lib/rules.js'
import { can, canAny, permsOf, staffRoleOf, ENV_ADMIN_ID } from '../src/lib/permissions.js'
import { redactOrder } from '../src/lib/scopeCore.js'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/routes')

// Every admin endpoint declared in these route files.
function routesIn(entry) {
  const [file, router = 'r'] = [].concat(entry) // some files name their admin router differently
  const src = fs.readFileSync(path.join(dir, file), 'utf8')
  return [...src.matchAll(new RegExp(`^${router}\\.(get|post|patch|put|delete)\\('([^']+)'`, 'gm'))].map((m) => [m[1].toUpperCase(), m[2].replace(/:[a-zA-Z]+/g, 'x1')])
}
const ADMIN_FILES = ['admin.js', 'studio.js', 'staff.js', 'followups.js', 'money.js', ['reviews.js', 'admin'], ['quotes.js', 'admin'], ['agreements.js', 'admin'], ['measureRequests.js', 'admin'], ['moodboard.js', 'admin'], ['library.js', 'admin'], ['backups.js', 'admin'], ['analytics.js', 'admin']]

test('every admin endpoint has an explicit permission rule (no accidental open doors)', () => {
  const missing = []
  for (const f of ADMIN_FILES) for (const [m, p] of routesIn(f)) if (ruleFor(m, p) == null) missing.push(`${m} ${p}  (${[].concat(f)[0]})`)
  assert.deepEqual(missing, [], `Add these to server/src/lib/rules.js:\n${missing.join('\n')}`)
})
test('the scanner finds the reviews admin routes (it once silently missed routers not named r)', () => {
  assert.equal(routesIn(['reviews.js', 'admin']).length, 3)
  assert.equal(routesIn('money.js').length, 16)
})
test('we really are scanning the route files', () => {
  const n = ADMIN_FILES.flatMap(routesIn).length
  assert.ok(n > 60, `expected 60+ routes, found ${n}`)
})

const roleCan = (staff, method, p) => { const need = ruleFor(method, p); return need ? canAny(staff, need) : staff === 'owner' }

test('owner can do everything that has a rule', () => {
  for (const f of ADMIN_FILES) for (const [m, p] of routesIn(f)) assert.ok(roleCan('owner', m, p), `${m} ${p}`)
})
test('tailor: no money, no customers, no settings, no staff, no audit', () => {
  const blocked = [['GET', '/analytics'], ['GET', '/transactions'], ['GET', '/finance/summary'], ['GET', '/payments'], ['POST', '/orders/x1/payments'], ['GET', '/invoice/x1'],
    ['GET', '/clients'], ['GET', '/clients/x1'], ['POST', '/clients'], ['GET', '/search'], ['GET', '/settings'], ['PUT', '/settings/invoice'], ['GET', '/staff'], ['POST', '/staff'], ['GET', '/audit'],
    ['POST', '/orders'], ['DELETE', '/orders/x1'], ['POST', '/orders/x1/confirm'], ['POST', '/team'], ['GET', '/gift-cards'], ['GET', '/followups'], ['POST', '/bookings'], ['PUT', '/products/x1/bom'], ['POST', '/materials/x1/adjust'], ['GET', '/costing'], ['GET', '/tax-report'], ['GET', '/orders/x1/costs'], ['GET', '/vendors'], ['POST', '/purchase-orders'], ['POST', '/purchasing/reorder'], ['GET', '/reviews'], ['PATCH', '/reviews/x1']]
  for (const [m, p] of blocked) assert.equal(roleCan('tailor', m, p), false, `tailor should NOT be able to ${m} ${p}`)
  const allowed = [['GET', '/orders'], ['PATCH', '/orders/x1'], ['POST', '/orders/x1/media'], ['GET', '/orders/x1/events'], ['GET', '/tasks'], ['PATCH', '/tasks/x1'], ['GET', '/materials'], ['GET', '/products'], ['GET', '/schedule'], ['GET', '/dashboard'], ['GET', '/security/status']]
  for (const [m, p] of allowed) assert.equal(roleCan('tailor', m, p), true, `tailor SHOULD be able to ${m} ${p}`)
})
test('front desk: customers, orders, payments, invoices, follow-ups yes; finance, settings, staff, audit, deletes no', () => {
  const allowed = [['GET', '/clients'], ['POST', '/clients'], ['PATCH', '/clients/x1'], ['POST', '/orders'], ['PATCH', '/orders/x1'], ['POST', '/orders/x1/payments'], ['GET', '/invoice/x1'], ['GET', '/followups'], ['POST', '/followups/log'], ['GET', '/schedule'], ['POST', '/bookings'], ['GET', '/settings'], ['POST', '/materials/x1/adjust'], ['GET', '/gift-cards'], ['GET', '/vendors'], ['POST', '/vendors'], ['POST', '/purchase-orders'], ['POST', '/purchase-orders/x1/receive'], ['POST', '/purchasing/reorder'], ['GET', '/reviews'], ['PATCH', '/reviews/x1']]
  for (const [m, p] of allowed) assert.equal(roleCan('frontdesk', m, p), true, `front desk SHOULD ${m} ${p}`)
  const blocked = [['GET', '/analytics'], ['GET', '/transactions'], ['POST', '/transactions'], ['GET', '/payments'], ['GET', '/finance/summary'], ['PUT', '/settings/business'], ['GET', '/staff'], ['PATCH', '/staff/x1'], ['GET', '/audit'],
    ['DELETE', '/orders/x1'], ['DELETE', '/clients/x1'], ['DELETE', '/materials/x1'], ['POST', '/products'], ['POST', '/team'], ['POST', '/tasks'],
    ['GET', '/costing'], ['GET', '/tax-report'], ['GET', '/orders/x1/costs'], ['POST', '/orders/x1/costs'], ['POST', '/purchase-orders/x1/pay'], ['DELETE', '/vendors/x1'], ['DELETE', '/purchase-orders/x1'], ['DELETE', '/reviews/x1']]
  for (const [m, p] of blocked) assert.equal(roleCan('frontdesk', m, p), false, `front desk should NOT ${m} ${p}`)
})
test('an endpoint nobody wrote a rule for is owner-only', () => {
  assert.equal(ruleFor('GET', '/brand-new-endpoint'), null)
  assert.equal(roleCan('frontdesk', 'GET', '/brand-new-endpoint'), false)
  assert.equal(roleCan('tailor', 'GET', '/brand-new-endpoint'), false)
})
test('roles: existing admins (no staff_role) are owners; clients are nothing; env admin is owner', () => {
  assert.equal(staffRoleOf({ role: 'admin' }), 'owner')
  assert.equal(staffRoleOf({ role: 'admin', staff_role: 'tailor' }), 'tailor')
  assert.equal(staffRoleOf({ role: 'admin', staff_role: 'hacker' }), 'owner') // unknown value falls back to the pre-upgrade behaviour, never to a made-up role
  assert.equal(staffRoleOf({ role: 'client', staff_role: 'owner' }), null)     // staff_role means nothing without role=admin
  assert.equal(staffRoleOf({ id: ENV_ADMIN_ID, role: 'admin', staff_role: 'tailor' }), 'owner')
  assert.equal(staffRoleOf(null), null)
  assert.deepEqual(permsOf(null), []); assert.equal(can(null, 'dashboard'), false)
})
test('tailor view of an order carries no prices, payments, contact details or private notes', () => {
  const o = { id: 'o1', order_no: 3, stage: 'Sewing', total_ngn: 350000, paid_ngn: 100000, share_token: 'secret', internal_notes: 'she will pay late',
    items: [{ name: 'Gown', qty: 1, price: 350000, fabric: 'Lace' }], profiles: { full_name: 'Amaka', phone: '0805', email: 'a@b.c' }, details: { fabric: 'Lace' }, measurements: { Bust: 91 } }
  const r = redactOrder(o), text = JSON.stringify(r)
  for (const leak of ['350000', '100000', 'secret', 'late', '0805', 'a@b.c', 'total_ngn', 'paid_ngn']) assert.ok(!text.includes(leak), `leaked ${leak}`)
  assert.equal(r.items[0].name, 'Gown'); assert.equal(r.profiles.full_name, 'Amaka'); assert.deepEqual(r.measurements, { Bust: 91 })
})
