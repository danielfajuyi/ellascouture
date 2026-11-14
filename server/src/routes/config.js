import { Router } from 'express'
import { wrap } from '../lib/util.js'

const r = Router()
let cache = { at: 0, data: null }

// Public settings the site needs (VAT display, business details on receipts)
r.get('/config', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300')
  res.json({
    vatEnabled: process.env.VAT_ENABLED === 'true',
    vatRate: Number(process.env.VAT_RATE_PERCENT || 7.5),
    business: { name: process.env.BUSINESS_NAME || 'Ella’s Couture', address: process.env.BUSINESS_ADDRESS || '', taxId: process.env.BUSINESS_TAX_ID || '' },
  })
})

// Live exchange rates from NGN (open.er-api.com, no key needed). Cached for 6 hours.
r.get('/rates', wrap(async (_req, res) => {
  res.set('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
  if (cache.data && Date.now() - cache.at < 6 * 3600e3) return res.json(cache.data)
  try {
    const j = await (await fetch('https://open.er-api.com/v6/latest/NGN')).json()
    if (j.result === 'success') {
      cache = { at: Date.now(), data: { base: 'NGN', updated: j.time_last_update_utc, rates: { NGN: 1, USD: j.rates.USD, GBP: j.rates.GBP, EUR: j.rates.EUR } } }
      return res.json(cache.data)
    }
  } catch { /* fall through */ }
  res.json(cache.data || { base: 'NGN', updated: null, rates: null })
}))

export default r
