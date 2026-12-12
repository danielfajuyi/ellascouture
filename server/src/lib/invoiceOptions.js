// What an invoice may be shown in. PURE.
export const INVOICE_LANGS = ['en', 'fr', 'es', 'pt']
export const INVOICE_CURRENCIES = ['NGN', 'USD', 'GBP', 'EUR', 'CAD']

// Validate and tidy the options sent from the admin. Returns { patch } or { error }.
export function cleanInvoiceOptions(b = {}) {
  const patch = {}
  if (b.inv_lang !== undefined) { if (!INVOICE_LANGS.includes(b.inv_lang)) return { error: 'Unsupported invoice language' }; patch.inv_lang = b.inv_lang }
  if (b.inv_currency !== undefined) {
    if (!INVOICE_CURRENCIES.includes(b.inv_currency)) return { error: 'Unsupported currency' }
    patch.inv_currency = b.inv_currency
    if (b.inv_currency === 'NGN') { patch.inv_rate = null; patch.inv_rate_on = null }
    else {
      const rate = Number(b.inv_rate)
      if (!(rate > 0) || rate > 1e7) return { error: 'Enter the exchange rate (naira per 1 ' + b.inv_currency + ')' }
      patch.inv_rate = Math.round(rate * 100) / 100; patch.inv_rate_on = new Date().toISOString().slice(0, 10)
    }
  }
  return { patch }
}
// naira → foreign, at the rate saved on the invoice (rate = naira per 1 unit)
export const convert = (ngn, rate) => (rate > 0 ? Math.round((Number(ngn || 0) / rate) * 100) / 100 : null)
