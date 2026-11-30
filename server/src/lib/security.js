import crypto from 'node:crypto'
import { db } from './db.js'
import { makeMfa } from './mfa.js'

// The key that encrypts 2FA secrets in the database. Set MFA_KEY to rotate it independently;
// otherwise it is derived from JWT_SECRET / the service key (never a public default).
const key = () => process.env.MFA_KEY || process.env.JWT_SECRET
  || (process.env.SUPABASE_SERVICE_ROLE_KEY && crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update('ellas-mfa-v1').digest('hex'))
  || (() => { throw new Error('Set JWT_SECRET (or MFA_KEY) in the server environment') })()

export const mfa = makeMfa({ db, get key() { return key() } })
