import { createContext, useContext, useEffect, useState } from 'react'

// Used until live rates load (or if they can't be fetched).
const FALLBACK = { NGN: 1, USD: 0.00065, GBP: 0.0005, EUR: 0.0006 }
const SYMBOL = { NGN: '₦', USD: '$', GBP: '£', EUR: '€' }

const Ctx = createContext(null)
export const useCurrency = () => useContext(Ctx)

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState('NGN')
  const [rates, setRates] = useState(FALLBACK)

  // Live rates from the API (cached for 6 hours on the server). Prices are stored in NGN.
  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || ''}/api/rates`).then((r) => r.json()).then((j) => { if (j.rates) setRates({ ...FALLBACK, ...j.rates }) }).catch(() => {})
  }, [])

  const format = (ngn = 0) => SYMBOL[currency] + (ngn * rates[currency]).toLocaleString(undefined, { maximumFractionDigits: currency === 'NGN' ? 0 : 2 })
  return <Ctx.Provider value={{ currency, setCurrency, format, currencies: Object.keys(FALLBACK) }}>{children}</Ctx.Provider>
}
