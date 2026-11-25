import { createContext, useContext, useEffect, useState } from 'react'

// Public studio settings (business details, website content) loaded once from /api/config.
const Ctx = createContext({ business: {}, site: {}, measure: {}, vatEnabled: false })
export const useConfig = () => useContext(Ctx)
export function ConfigProvider({ children }) {
  const [cfg, setCfg] = useState({ business: {}, site: { gallery: [] }, measure: {}, vatEnabled: false })
  useEffect(() => { fetch(`${import.meta.env.VITE_API_URL || ''}/api/config`).then((r) => r.json()).then((j) => j?.business && setCfg(j)).catch(() => {}) }, [])
  return <Ctx.Provider value={{ ...cfg, reload: () => fetch(`${import.meta.env.VITE_API_URL || ''}/api/config`).then((r) => r.json()).then(setCfg).catch(() => {}) }}>{children}</Ctx.Provider>
}
