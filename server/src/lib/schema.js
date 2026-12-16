// Lets the API keep working for customers while a new migration has not been run yet (it asks once, then remembers).
import { db } from './db.js'

const cache = new Map() // key -> { ok, at }
export async function ready(key, table, cols = '*') {
  const hit = cache.get(key)
  if (hit?.ok) return true
  if (hit && Date.now() - hit.at < 30_000) return false
  let ok = false
  try { const { error } = await db.from(table).select(cols).limit(1); ok = !error } catch { ok = false }
  cache.set(key, { ok, at: Date.now() })
  return ok
}
export const hasV7 = () => ready('v7', 'orders', 'event_date,requires_contract,timeline_overrides,production_started_on')
export const hasAgreements = () => ready('agreements', 'agreements', 'id')
export const V7_ORDER_COLS = 'event_date,event_name,requires_contract,production_started_on,timeline_overrides'
export const hasV8 = () => ready('v8', 'orders', 'order_kind,repeat_of')
export const V8_ORDER_COLS = 'order_kind,repeat_of'
export const hasV9 = () => ready('v9', 'orders', 'source')
