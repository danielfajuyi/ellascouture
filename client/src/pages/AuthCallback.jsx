import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { setToken } from '../lib/api'
import { useAuth } from '../context/AuthContext'

export default function AuthCallback() {
  const nav = useNavigate()
  const { user, isAdmin, loading, refreshProfile } = useAuth()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    // Check hash or query for access_token (standard OAuth response)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const searchParams = new URLSearchParams(window.location.search)
    const token = hashParams.get('access_token') || searchParams.get('token') || searchParams.get('access_token')

    if (token) {
      setToken(token)
      refreshProfile()
    }
  }, [])

  useEffect(() => {
    if (loading || !user) return
    const from = sessionStorage.getItem('ellas-from')
    sessionStorage.removeItem('ellas-from')
    nav(from || (isAdmin ? '/admin' : '/dashboard'), { replace: true })
  }, [user, loading, isAdmin])

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [])

  return (
    <section className="sec top">
      <div className="wrap" style={{ maxWidth: 520 }}>
        <p className="kicker">One moment</p>
        <h1 className="h2">Signing you in…</h1>
        {slow && !user && <p className="muted" style={{ marginTop: 24 }}>This is taking a while. <Link to="/login" style={{ textDecoration: 'underline' }}>Try signing in again</Link>.</p>}
      </div>
    </section>
  )
}
