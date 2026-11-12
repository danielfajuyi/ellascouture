import crypto from 'crypto'

const BASE = 'https://api.paystack.co'
const secret = () => process.env.PAYSTACK_SECRET_KEY

export const paystackReady = () => Boolean(secret())

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: { Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json' },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.status) throw Object.assign(new Error(json.message || 'Paystack error'), { status: 502 })
  return json.data
}

export const initialize = (body) => call('/transaction/initialize', { method: 'POST', body: JSON.stringify(body) })
export const verify = (reference) => call(`/transaction/verify/${encodeURIComponent(reference)}`)

// Paystack signs webhooks with HMAC-SHA512 of the raw body, using your secret key.
export function validSignature(raw, signature) {
  if (!secret() || !signature) return false
  const hash = crypto.createHmac('sha512', secret()).update(raw).digest('hex')
  try { return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(String(signature))) } catch { return false }
}
