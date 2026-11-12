import { createContext, useContext, useState } from 'react'

// Prices are stored in NGN. These rates are PLACEHOLDERS: replace with a live source.
const RATES = { NGN: 1, USD: 0.00065, GBP: 0.0005, EUR: 0.0006 }
const SYMBOL = { NGN: '₦', USD: '$', GBP: '£', EUR: '€' }

const Ctx = createContext(null)
export const useCurrency = () => useContext(Ctx)

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState('NGN')
  const format = (ngn = 0) => SYMBOL[currency] + (ngn * RATES[currency]).toLocaleString(undefined, { maximumFractionDigits: currency === 'NGN' ? 0 : 2 })
  return <Ctx.Provider value={{ currency, setCurrency, format, currencies: Object.keys(RATES) }}>{children}</Ctx.Provider>
}
