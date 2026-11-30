// WHO may call WHICH admin endpoint. Paths are relative to /api/admin.
// First matching rule wins. An endpoint with no rule is refused for everyone except owners,
// and server/test/rules.test.js fails if a route is added without a rule here.
const any = (...p) => p
export const RULES = [
  // --- own security + status: any signed-in staff ---
  ['*', /^\/security(\/|$)/, 'dashboard'],
  ['GET', /^\/setup-check$/, 'dashboard'],
  ['GET', /^\/dashboard$/, 'dashboard'],
  ['GET', /^\/alerts$/, 'dashboard'],
  ['GET', /^\/team$/, 'dashboard'],

  // --- owner only ---
  ['*', /^\/staff(\/|$)/, 'staff'],
  ['*', /^\/audit(\/|$)/, 'audit'],
  ['GET', /^\/(stats|analytics|payments)$/, 'finance'],
  ['*', /^\/(transactions|finance)(\/|$)/, 'finance'],
  ['PUT', /^\/settings\/[^/]+$/, 'settings'],
  ['GET', /^\/settings$/, any('settings', 'settings.read')],
  ['POST', /^\/team$/, 'team.manage'],
  ['PATCH', /^\/team\/[^/]+$/, 'team.manage'],
  ['DELETE', /^\/team\/[^/]+$/, 'team.manage'],

  // --- customers ---
  ['GET', /^\/search$/, 'customers'],
  ['DELETE', /^\/clients\/[^/]+$/, 'customers.delete'],
  ['*', /^\/clients(\/|$)/, 'customers'],
  ['*', /^\/measurements\/[^/]+$/, 'customers'],

  // --- orders ---
  ['DELETE', /^\/orders\/[^/]+$/, 'orders.delete'],
  ['POST', /^\/orders\/[^/]+\/payments$/, 'payments.record'],
  ['POST', /^\/orders\/[^/]+\/confirm$/, 'orders'],
  ['POST', /^\/orders$/, 'orders'],
  ['GET', /^\/invoice\/[^/]+$/, 'invoices'],
  ['GET', /^\/orders$/, any('orders', 'orders.assigned')],
  ['PATCH', /^\/orders\/[^/]+$/, any('orders', 'orders.assigned')],
  ['GET', /^\/orders\/[^/]+\/events$/, any('orders', 'orders.assigned')],
  ['POST', /^\/orders\/[^/]+\/events$/, any('orders', 'orders.assigned')],
  ['POST', /^\/orders\/[^/]+\/media$/, any('orders', 'orders.assigned')],
  ['DELETE', /^\/media\/[^/]+$/, any('orders', 'orders.assigned')],

  // --- schedule, tasks ---
  ['GET', /^\/schedule$/, any('schedule', 'schedule.mine')],
  ['*', /^\/bookings(\/|$)/, 'schedule'],
  ['GET', /^\/tasks$/, any('tasks.view', 'tasks.mine', 'team.manage')],
  ['PATCH', /^\/tasks\/[^/]+$/, any('team.manage', 'tasks.mine')],
  ['*', /^\/tasks(\/|$)/, 'team.manage'],

  // --- studio supplies ---
  ['GET', /^\/products$/, any('products.view', 'products.edit')],
  ['*', /^\/products(\/|$)/, 'products.edit'],
  ['GET', /^\/materials(\/|$)/, 'inventory.view'],
  ['DELETE', /^\/materials\/[^/]+$/, 'inventory.delete'],
  ['*', /^\/materials(\/|$)/, 'inventory.edit'],

  // --- communication ---
  ['*', /^\/(gift-cards|contact-messages|messages)(\/|$)/, 'inbox'],
  ['*', /^\/followups(\/|$)/, 'followups'],
]

// Returns the permission(s) needed, or null when no rule matches.
export function ruleFor(method, path) {
  const p = String(path).replace(/\/+$/, '') || '/'
  for (const [m, re, perm] of RULES) if ((m === '*' || m === method) && re.test(p)) return perm
  return null
}
