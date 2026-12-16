#!/usr/bin/env node
// Check a downloaded backup is intact (no server, no database needed):  node scripts/verify-backup.mjs backup.zip
import fs from 'node:fs'
import { verifyArchive } from '../server/src/lib/exportCore.js'

const file = process.argv[2]
if (!file) { console.error('Usage: node scripts/verify-backup.mjs <backup.zip>'); process.exit(2) }
const r = verifyArchive(fs.readFileSync(file))
if (r.ok) { console.log(`OK: ${r.summary.rows.toLocaleString()} records in ${r.summary.tables} tables, made ${r.summary.generated_at}. Every checksum and row count matches.`); process.exit(0) }
console.error('PROBLEM with this backup:'); for (const p of r.problems) console.error(` - ${p}`); process.exit(1)
