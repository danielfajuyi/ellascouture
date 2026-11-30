import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { setSession } from '../lib/api'
import { useAuth } from '../context/AuthContext'

// Google sign-in returns here with the session in the address (after the #).
export default function AuthCallback() {
  const nav = useNavigate()
  const { user, isAdmin, loading, refreshProfile } = useAuth()
  const [problem, setProblem] = useState('')
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const q = new URLSearchParams(window.location.search)
    const err = h.get('error_description') || q.get('error_description') || q.get('error')
    if (err) return setProblem(decodeURIComponent(err.replace(/\+/g, ' ')))
    if (q.get('mfa')) { window.history.replaceState(null, '', window.location.pathname); return nav('/admin/login', { state: { mfa: q.get('mfa') }, replace: true }) }
    const token = h.get('access_token') || q.get('access_token') || q.get('token')
    if (!token) return setProblem('Google did not return a sign-in. Please try again.')
    setSession(token, h.get('refresh_token') || q.get('refresh_token'))
    if (q.get('from')) sessionStorage.setItem('ellas-from', q.get('from'))
    window.history.replaceState(null, '', window.location.pathname) // keep the token out of the address bar
    refreshProfile()
  }, [])

  useEffect(() => {
    if (loading || !user) return
    const from = sessionStorage.getItem('ellas-from')
    sessionStorage.removeItem('ellas-from')
    const safeFrom = from && (!from.startsWith('/admin') || isAdmin) ? from : (isAdmin ? '/admin' : '/dashboard')
    nav(safeFrom, { replace: true })
  }, [user, loading, isAdmin])
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t) }, [])

  return (
    <section className="sec top">
      <div className="wrap" style={{ maxWidth: 520, display: 'grid', gap: 20 }}>
        <p className="kicker">{problem ? 'Sign-in problem' : 'One moment'}</p>
        <h1 className="h2">{problem ? 'We couldn’t sign you in' : 'Signing you in…'}</h1>
        {problem && <p className="err">{problem}</p>}
        {(problem || (slow && !user)) && <p className="muted"><Link to="/login" style={{ textDecoration: 'underline' }}>Back to sign in</Link></p>}
      </div>
    </section>
  )
}
