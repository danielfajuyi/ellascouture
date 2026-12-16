// Pure helpers for the audit log (no database) so they can be tested.
const SECRET_KEY = /pass|token|secret|otp|authorization|api[_-]?key|invite|^code$|backup/i

export function redact(v, depth = 0) {
  if (v == null) return v
  if (depth > 4) return '…'
  if (typeof v === 'string') return v.length > 400 ? `${v.slice(0, 400)}…` : v
  if (typeof v !== 'object') return v
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => redact(x, depth + 1))
  const out = {}
  for (const [k, val] of Object.entries(v).slice(0, 40)) out[k] = SECRET_KEY.test(k) ? '••••' : redact(val, depth + 1)
  return out
}

// path (relative to /api/admin) -> which table it concerns
export const TABLE = { orders: 'orders', clients: 'profiles', staff: 'profiles', products: 'products', materials: 'materials', tasks: 'tasks', transactions: 'transactions', team: 'team_members', bookings: 'bookings', measurements: 'measurement_profiles', 'gift-cards': 'gift_cards', media: 'fitting_media', settings: 'settings', vendors: 'vendors', 'purchase-orders': 'purchase_orders', reviews: 'reviews', agreements: 'agreements', 'quote-requests': 'quote_requests', 'contract-templates': 'contract_templates', 'measurement-requests': 'measurement_requests', 'mood-pins': 'mood_pins', library: 'design_library', backups: 'backup_runs' }
const NOUN = { orders: 'order', clients: 'customer', staff: 'staff member', products: 'product', materials: 'material', tasks: 'task', transactions: 'ledger entry', team: 'team member', bookings: 'appointment', measurements: 'measurement set', 'gift-cards': 'gift card', media: 'fitting media', settings: 'settings', vendors: 'vendor', 'purchase-orders': 'purchase order', reviews: 'review', agreements: 'agreement', 'quote-requests': 'quote request', 'contract-templates': 'contract template', 'measurement-requests': 'measurement request', 'mood-pins': 'moodboard pin', library: 'library item', backups: 'backup', messages: 'message', finance: 'finance' }
const SKIP = [/^\/followups/, /^\/security(\/|$)/] // follow-ups are contact notes; security routes write their own entries

export function classify(method, path) {
  const segs = String(path).split('/').filter(Boolean)
  const entity = segs[0] || ''
  const id = segs[1] && !/^(summary|slots|confirm)$/.test(segs[1]) ? segs[1] : null
  const pattern = '/' + segs.map((s, i) => (i === 1 && id && entity !== 'settings' ? ':id' : s)).join('/')
  return { entity, id, table: TABLE[entity] || null, action: `${method} ${pattern}`, skip: SKIP.some((re) => re.test(path)) }
}

const pad = (n) => String(n).padStart(4, '0')
export function labelOf(entity, row) {
  row = row || {}
  switch (entity) {
    case 'orders': return row.order_no ? `ORD-${pad(row.order_no)}` : ''
    case 'clients': case 'staff': case 'team': return row.full_name || row.name || ''
    case 'tasks': return row.title || row.milestone || ''
    case 'transactions': return row.description || row.category || ''
    case 'bookings': return row.name || ''
    case 'settings': return row.key || ''
    case 'purchase-orders': return row.po_no ? `PO-${pad(row.po_no)}` : ''
    case 'reviews': return row.display_name || ''
    case 'agreements': return [row.title, row.order_code].filter(Boolean).join(' · ')
    case 'quote-requests': return row.name || ''
    case 'contract-templates': return row.name || ''
    case 'library': return row.title || ''
    case 'mood-pins': return row.note || ''
    default: return row.name || ''
  }
}
const money = (n) => `₦${Number(n || 0).toLocaleString('en-NG')}`

export function summarize({ method, path, entity, before, body = {} }) {
  const noun = NOUN[entity] || entity || 'record'
  const label = labelOf(entity, before) || labelOf(entity, body)
  const who = label ? ` ${label}` : ''
  const keys = Object.keys(body).filter((k) => !SECRET_KEY.test(k))
  if (/^\/orders\/[^/]+\/payments$/.test(path)) return `Recorded ${money(body.amount)} (${body.method || 'cash'}) on${who || ' an order'}`
  if (/^\/orders\/[^/]+\/confirm$/.test(path)) return `Confirmed${who || ' an order'} and deducted materials`
  if (/^\/orders\/[^/]+\/media$/.test(path)) return `Added fitting media to${who || ' an order'}`
  if (/^\/orders\/[^/]+\/events$/.test(path)) return `Added a note to${who || ' an order'}`
  if (/^\/backups$/.test(path) && method === 'POST') return 'Started a backup'
  if (/^\/orders\/[^/]+\/moodboard\/pins$/.test(path)) return `Pinned to the moodboard of${who || ' an order'}`
  if (/^\/orders\/[^/]+\/library$/.test(path)) return `Attached a library item to${who || ' an order'}`
  if (/^\/orders\/[^/]+\/library\/[^/]+$/.test(path)) return `Removed a library item from${who || ' an order'}`
  if (/^\/library\/from-order\/[^/]+$/.test(path)) return 'Saved an order to the design library'
  if (/^\/measurement-requests$/.test(path) && method === 'POST') return 'Sent a measurement request to a customer'
  if (/^\/orders\/[^/]+\/agreements$/.test(path)) return `Sent a ${body.kind || 'agreement'} to the customer for${who || ' an order'}`
  if (/^\/agreements\/[^/]+\/void$/.test(path)) return `Withdrew${who ? ` ${who.trim()}` : ' an agreement'}${body.reason ? ` (${body.reason})` : ''}`
  if (/^\/quote-requests\/[^/]+\/convert$/.test(path)) return `Turned${who || ' a quote request'} into an order`
  if (/^\/materials\/[^/]+\/adjust$/.test(path)) return `Adjusted stock of${who || ' a material'} by ${body.delta}${body.reason ? ` (${body.reason})` : ''}`
  if (/^\/gift-cards\/[^/]+\/(activate|void)$/.test(path)) return `${path.endsWith('activate') ? 'Activated' : 'Voided'} a gift card`
  if (/^\/staff\/[^/]+\/mfa-reset$/.test(path)) return `Reset two-step verification for${who || ' a staff member'}`
  if (/^\/staff\/[^/]+\/password$/.test(path)) return `Issued a new temporary password for${who || ' a staff member'}`
  if (/^\/settings\//.test(path)) return `Changed ${path.split('/')[2]} settings${keys.length ? `: ${keys.slice(0, 6).join(', ')}` : ''}`
  if (entity === 'staff' && method === 'POST') return `Added staff member ${body.full_name || body.email || ''} as ${body.staff_role || 'front desk'}`.trim()
  if (entity === 'staff' && method === 'PATCH') return `Changed access for${who || ' a staff member'}${body.staff_role ? ` to ${body.staff_role}` : ''}`
  if (entity === 'staff' && method === 'DELETE') return `Removed staff access for${who || ' a staff member'}`
  if (method === 'DELETE') return `Deleted ${noun}${who}`
  if (method === 'POST') return `Created ${noun}${who}`
  return `Updated ${noun}${who}${keys.length ? `: ${keys.slice(0, 6).join(', ')}` : ''}`
}

// Only the fields that are being changed, with their previous values.
export function pickBefore(before, body, method) {
  if (!before) return null
  if (method === 'DELETE') return redact(before)
  const out = {}
  for (const k of Object.keys(body || {})) if (k in before) out[k] = before[k]
  return Object.keys(out).length ? redact(out) : null
}
