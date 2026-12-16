// Running a backup (database + storage side). The rules for what goes in live in exportCore.js.
import { db } from './db.js'
import { createZip } from './zipCore.js'
import { EXPORT_TABLES, buildBackupFiles, sha256, pruneList } from './exportCore.js'

const BUCKET = 'backups', PAGE = 1000, MAX_ROWS = 250_000
const missing = (e) => e && (['42P01', 'PGRST205', 'PGRST200'].includes(e.code) || /does not exist|schema cache|Could not find the table/i.test(e.message || ''))

// Every row of a table, in a stable order. A table that has not been created yet is skipped (older installs); any other error stops the backup rather than quietly writing a partial one.
async function fetchAll(t, counter) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(t.name).select('*').order(t.order, { ascending: true }).range(from, from + PAGE - 1)
    if (error) { if (missing(error)) return { skipped: 'table not created yet' }; throw new Error(`${t.name}: ${error.message}`) }
    rows.push(...data)
    counter.n += data.length
    if (counter.n > MAX_ROWS) throw new Error('Your data is too large for the built-in backup. Use Supabase’s own backups or ask for a streaming export.')
    if (data.length < PAGE) break
  }
  return { rows }
}

export async function runBackup({ kind = 'manual', by = null } = {}) {
  const started = await db.from('backup_runs').insert({ kind, status: 'running', created_by: by?.id || null, created_by_name: by?.full_name || (kind === 'scheduled' ? 'Scheduled backup' : null) }).select().single()
  if (started.error) throw new Error(`Run migration_v9.sql first (${started.error.message})`)
  const run = started.data
  try {
    const results = {}, counter = { n: 0 }
    for (const t of EXPORT_TABLES) results[t.name] = await fetchAll(t, counter)
    const { files, manifest } = buildBackupFiles(results, { kind })
    const zip = createZip(files), now = new Date()
    const path = `${now.getUTCFullYear()}/${now.toISOString().replace(/[:.]/g, '-')}-${run.id.slice(0, 8)}.zip`
    const up = await db.storage.from(BUCKET).upload(path, zip, { contentType: 'application/zip', upsert: false })
    if (up.error) throw new Error(`Could not save the file: ${up.error.message}. Check that a PRIVATE storage bucket named "${BUCKET}" exists.`)
    const done = (await db.from('backup_runs').update({ status: 'ok', bytes: zip.length, rows: manifest.total_rows, tables: Object.values(manifest.tables).filter((t) => !t.skipped).length, sha256: sha256(zip), path, finished_at: new Date().toISOString() }).eq('id', run.id).select().single()).data
    await prune()
    return done
  } catch (e) {
    await db.from('backup_runs').update({ status: 'failed', error: String(e.message || e).slice(0, 300), finished_at: new Date().toISOString() }).eq('id', run.id)
    throw e
  }
}

// Keep the newest 8; delete the older files from storage as well as the log rows.
async function prune() {
  try {
    const { data } = await db.from('backup_runs').select('id,status,created_at,path').order('created_at', { ascending: false }).limit(200)
    const gone = pruneList(data || [], { keep: 8 })
    const paths = gone.map((r) => r.path).filter(Boolean)
    if (paths.length) await db.storage.from(BUCKET).remove(paths)
    if (gone.length) await db.from('backup_runs').delete().in('id', gone.map((r) => r.id))
  } catch { /* tidying is best-effort */ }
}
export const signedUrl = async (path, seconds = 120) => { const r = await db.storage.from(BUCKET).createSignedUrl(path, seconds, { download: true }); if (r.error) throw new Error(r.error.message); return r.data.signedUrl }
export const downloadBackup = async (path) => { const r = await db.storage.from(BUCKET).download(path); if (r.error) throw new Error(r.error.message); return Buffer.from(await r.data.arrayBuffer()) }
