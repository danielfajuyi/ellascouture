// Roles and what each may do. Pure data + tiny helpers (no database), so it is easy to test.
// profiles.role = 'admin' means "may enter the studio". profiles.staff_role says what they may do.
// An existing admin with no staff_role is an owner, so upgrading never locks anyone out.
export const ENV_ADMIN_ID = '00000000-0000-0000-0000-000000000001'
export const STAFF_ROLES = ['owner', 'frontdesk', 'tailor']
export const ROLE_LABEL = { owner: 'Owner', frontdesk: 'Front desk', tailor: 'Tailor' }

export const ALL_PERMS = [
  'dashboard', 'finance', 'settings', 'settings.read', 'staff', 'audit',
  'customers', 'customers.delete', 'orders', 'orders.assigned', 'orders.delete', 'payments.record', 'invoices',
  'schedule', 'schedule.mine', 'inventory.view', 'inventory.edit', 'inventory.delete', 'products.view', 'products.edit',
  'team.manage', 'tasks.view', 'tasks.mine', 'inbox', 'followups', 'purchasing', 'reviews',
  'quotes', 'agreements', 'contracts.manage', 'library.view', 'library.edit',
  'backup', 'analytics',
]

const MATRIX = {
  owner: ALL_PERMS,
  frontdesk: ['dashboard', 'settings.read', 'customers', 'orders', 'payments.record', 'invoices', 'schedule', 'inventory.view', 'inventory.edit', 'products.view', 'tasks.view', 'inbox', 'followups', 'purchasing', 'reviews', 'quotes', 'agreements', 'library.view', 'library.edit'],
  tailor: ['dashboard', 'orders.assigned', 'tasks.mine', 'inventory.view', 'products.view', 'schedule.mine', 'library.view'],
}

export function staffRoleOf(profile) {
  if (!profile || profile.role !== 'admin') return null
  if (profile.id === ENV_ADMIN_ID) return 'owner'
  return STAFF_ROLES.includes(profile.staff_role) ? profile.staff_role : 'owner'
}
export const permsOf = (staff) => (staff ? [...(MATRIX[staff] || [])] : [])
export const can = (staff, perm) => Boolean(staff) && (MATRIX[staff] || []).includes(perm)
export const canAny = (staff, perms) => [].concat(perms).some((p) => can(staff, p))
