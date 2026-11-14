import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setSession } from '../lib/api'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshProfile = async () => {
    if (!getToken()) { setUser(null); setProfile(null); setLoading(false); return null }
    try {
      const data = await api('/me')
      setProfile(data)
      setUser(data ? { id: data.id, email: data.email || '' } : null)
      return data
    } catch {
      setSession('')
      setUser(null); setProfile(null)
      return null
    } finally { setLoading(false) }
  }

  useEffect(() => { refreshProfile() }, [])

  const accept = (res) => {
    if (res.token) setSession(res.token, res.refresh_token)
    if (res.profile) setProfile(res.profile)
    if (res.user) setUser(res.user)
    return res
  }
  const login = async (email, password) => accept(await api('/auth/login', { method: 'POST', body: { email, password } }))
  const signup = async ({ full_name, email, password }) => accept(await api('/auth/register', { method: 'POST', body: { full_name, email, password } }))

  const signOut = () => {
    setSession('')
    setUser(null); setProfile(null)
    api('/auth/logout', { method: 'POST' }).catch(() => {})
  }

  // Google: the API sends the browser to Supabase/Google, which returns to /auth/callback
  const signInWithGoogle = (from) => {
    if (from) sessionStorage.setItem('ellas-from', from)
    const q = from ? `?from=${encodeURIComponent(from)}` : ''
    window.location.href = `${import.meta.env.VITE_API_URL || ''}/api/auth/google${q}`
  }

  return (
    <Ctx.Provider value={{ token: getToken(), user, profile, loading, isAdmin: profile?.role === 'admin', login, signup, signOut, signInWithGoogle, refreshProfile }}>
      {children}
    </Ctx.Provider>
  )
}
