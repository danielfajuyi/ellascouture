// Data export and backups: what goes in, what is left out, how it is written, and how it is checked. PURE.
import crypto from 'node:crypto'
import { readZip } from './zipCore.js'

export const FORMAT_VERSION = 1
// The order column is what makes paging stable. `redact` removes secrets from the export.
export const EXPORT_TABLES = [
  ['profiles'], ['orders'], ['payments'], ['transactions'], ['order_events'], ['order_materials', 'order_id'], ['bookings'], ['contact_messages'],
  ['measurement_profiles'], ['measurement_requests'], ['quote_requests'], ['agreements'], ['contract_templates'], ['reviews'], ['gift_cards'],
  ['products'], ['product_materials', 'product_id'], ['materials'], ['stock_movements'], ['vendors'], ['purchase_orders'], ['purchase_order_items'], ['po_payments'],
  ['tasks'], ['team_members'], ['fitting_media'], ['mood_pins'], ['mood_comments'], ['design_library'], ['order_library', 'order_id'],
  ['settings', 'key'], ['followup_log'], ['message_log'], ['notifications'], ['audit_log'],
].map(([name, order = 'id']) => ({ name, order }))
// Never exported: admin_mfa (two-step secrets and backup codes), push_subscriptions (device keys, which re-subscribe on their own) and backup_runs (just a log of these backups).
export const NEVER_EXPORT = ['admin_mfa', 'push_subscriptions', 'backup_runs']
// Columns removed from every table. Private links and secrets can be re-issued; they should not sit in a file someone might email.
export const REDACT = ['token', 'share_token', 'secret', 'totp_secret', 'backup_codes', 'password', 'password_hash', 'auth', 'p256dh']

export const redactRow = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !REDACT.includes(k)))

const cellText = (v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
// A spreadsheet runs text that starts with = + - @ as a formula. Prefix those strings so opening a backup in Excel can never run anything.
const guard = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v)
export function csvCell(v) {
  const s = cellText(guard(v))
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function toCsv(rows, columns) {
  const cols = columns || [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return `\uFEFF${[cols.map(csvCell).join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n')}\r\n` // BOM so Excel reads UTF-8 (₦, accents)
}
export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')

// results: { tableName: { rows: [...] } | { skipped: 'reason' } }
export function buildBackupFiles(results, { now = new Date(), app = 'Ella’s Couture', kind = 'manual' } = {}) {
  const files = [], tables = {}
  for (const [name, r] of Object.entries(results)) {
    if (NEVER_EXPORT.includes(name)) continue
    if (!r || r.skipped) { tables[name] = { skipped: r?.skipped || 'not available' }; continue }
    const rows = r.rows.map(redactRow), json = JSON.stringify(rows, null, 1), csv = toCsv(rows)
    files.push({ name: `json/${name}.json`, data: json }, { name: `csv/${name}.csv`, data: csv })
    tables[name] = { rows: rows.length, json_sha256: sha256(json), csv_sha256: sha256(csv) }
  }
  const manifest = { app, format: FORMAT_VERSION, kind, generated_at: now.toISOString(), tables, total_rows: Object.values(tables).reduce((s, t) => s + (t.rows || 0), 0), excluded: NEVER_EXPORT, redacted_columns: REDACT }
  const readme = `${app} data export\nGenerated ${manifest.generated_at} (${kind}).\n\ncsv/   one spreadsheet per table (opens in Excel or Google Sheets). Text starting with = + - @ is prefixed with ' so it can never run as a formula.\njson/  the same data with exact types (use this to restore).\nmanifest.json  row counts and SHA-256 checksums so you can prove nothing was changed or lost.\n\nLeft out on purpose: two-step login secrets, device push keys, and private link tokens (they can be re-issued).\nThis is a copy of the data, not a one-click restore. Supabase's own backups are the way to restore a whole database.\n`
  files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) }, { name: 'README.txt', data: readme })
  return { files, manifest }
}

// Check a backup file: every listed file present, checksums and row counts match. Returns { ok, problems[], summary }.
export function verifyArchive(buf) {
  const problems = []
  let entries
  try { entries = readZip(buf) } catch (e) { return { ok: false, problems: [`Unreadable archive: ${e.message}`] } }
  const byName = new Map(entries.map((e) => [e.name, e.data]))
  const mf = byName.get('manifest.json')
  if (!mf) return { ok: false, problems: ['manifest.json is missing'] }
  let m
  try { m = JSON.parse(mf.toString('utf8')) } catch { return { ok: false, problems: ['manifest.json is not valid'] } }
  let rows = 0
  for (const [name, t] of Object.entries(m.tables || {})) {
    if (t.skipped) continue
    const js = byName.get(`json/${name}.json`), csv = byName.get(`csv/${name}.csv`)
    if (!js) { problems.push(`${name}: json file missing`); continue }
    if (!csv) problems.push(`${name}: csv file missing`)
    if (sha256(js) !== t.json_sha256) problems.push(`${name}: json checksum does not match`)
    if (csv && sha256(csv) !== t.csv_sha256) problems.push(`${name}: csv checksum does not match`)
    let n = -1
    try { n = JSON.parse(js.toString('utf8')).length } catch { problems.push(`${name}: json unreadable`) }
    if (n !== t.rows) problems.push(`${name}: expected ${t.rows} rows, found ${n}`)
    rows += Math.max(0, n)
  }
  if (rows !== m.total_rows) problems.push(`total rows ${rows} does not match manifest ${m.total_rows}`)
  return { ok: problems.length === 0, problems, summary: { generated_at: m.generated_at, tables: Object.keys(m.tables || {}).length, rows } }
}

// Keep the newest N successful backups; failed runs older than a week are tidied too. Returns the runs to delete.
export function pruneList(runs, { keep = 8, now = Date.now() } = {}) {
  const ok = runs.filter((r) => r.status === 'ok').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  const old = ok.slice(keep)
  const failed = runs.filter((r) => r.status !== 'ok' && now - Date.parse(r.created_at) > 7 * 864e5)
  return [...old, ...failed]
}
// Is the studio protected? A backup that is too old is the same as no backup.
export function backupStatus(runs, { now = Date.now(), staleDays = 10 } = {}) {
  const last = runs.filter((r) => r.status === 'ok').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0]
  if (!last) return { state: 'never', days: null, last: null }
  const days = Math.floor((now - Date.parse(last.created_at)) / 864e5)
  return { state: days > staleDays ? 'stale' : 'ok', days, last }
}
