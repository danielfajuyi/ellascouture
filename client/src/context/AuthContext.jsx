import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from '../lib/api'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshProfile = async () => {
    const token = getToken()
    if (!token) {
      setUser(null)
      setProfile(null)
      setLoading(false)
      return null
    }
    try {
      const data = await api('/me')
      setProfile(data)
      setUser(data ? { id: data.id, email: data.email || '' } : null)
      return data
    } catch {
      setToken('')
      setUser(null)
      setProfile(null)
      return null
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refreshProfile()
  }, [])

  const login = async (email, password) => {
    const res = await api('/auth/login', { method: 'POST', body: { email, password } })
    if (res.token) setToken(res.token)
    if (res.profile) setProfile(res.profile)
    if (res.user) setUser(res.user)
    return res
  }

  const signup = async ({ full_name, email, password }) => {
    const res = await api('/auth/register', { method: 'POST', body: { full_name, email, password } })
    if (res.token) setToken(res.token)
    if (res.profile) setProfile(res.profile)
    if (res.user) setUser(res.user)
    return res
  }

  const signOut = () => {
    setToken('')
    setUser(null)
    setProfile(null)
    api('/auth/logout', { method: 'POST' }).catch(() => {})
  }

  const signInWithGoogle = (from) => {
    if (from) sessionStorage.setItem('ellas-from', from)
    window.location.href = `${import.meta.env.VITE_API_URL || ''}/api/auth/google`
  }

  return (
    <Ctx.Provider
      value={{
        token: getToken(),
        user,
        profile,
        loading,
        isAdmin: profile?.role === 'admin',
        login,
        signup,
        signOut,
        signInWithGoogle,
        refreshProfile,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
