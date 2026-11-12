import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, setToken } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { GoogleIcon } from '../Login'

// Separate admin sign-in / sign-up. Sign-up needs the studio's invite code (ADMIN_INVITE_CODE on the server).
export default function AdminAuth({ mode }) {
  const nav = useNavigate()
  const { user, isAdmin, loading, login, signInWithGoogle, signOut, refreshProfile } = useAuth()
  const [f, setF] = useState({ full_name: '', email: '', password: '', code: '' })
  const [claim, setClaim] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (!loading && user && isAdmin) nav('/admin', { replace: true })
  }, [user, loading, isAdmin])

  async function run(fn) {
    setErr('')
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setErr(e.message || 'Operation failed')
    }
    setBusy(false)
  }

  const handleLogin = (e) => {
    e.preventDefault()
    run(async () => {
      await login(f.email, f.password)
      await refreshProfile()
    })
  }

  const handleSignup = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api('/admin-auth/register', { method: 'POST', body: f })
      if (res.token) setToken(res.token)
      await refreshProfile()
    })
  }

  const claimAccess = () =>
    run(async () => {
      await api('/admin-auth/claim', { method: 'POST', body: { code: claim } })
      await refreshProfile()
    })

  const google = () => signInWithGoogle('/admin')

  const signedInNotAdmin = !loading && user && !isAdmin
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div><img src="/logo.png" alt="Ella’s Couture" style={{ height: 80, filter: 'invert(1)', mixBlendMode: 'screen' }} /></div>
        <div><p className="kicker">Studio admin</p><h1 className="h2" style={{ marginTop: 8 }}>{mode === 'login' ? 'Admin sign in' : 'Create admin account'}</h1></div>

        {signedInNotAdmin ? (
          <div style={{ display: 'grid', gap: 20 }}>
            <p className="muted">You’re signed in as <b>{user.email}</b>, but this account is not an admin. If you were given an invite code, enter it to claim admin access.</p>
            <label className="field"><span>Invite code</span><input type="password" value={claim} onChange={(e) => setClaim(e.target.value)} /></label>
            {err && <p className="err">{err}</p>}
            <div className="row"><button className="btn solid" disabled={busy || !claim} onClick={claimAccess}>Claim admin access</button><button className="btn" onClick={signOut}>Sign out</button></div>
          </div>
        ) : mode === 'login' ? (
          <form onSubmit={handleLogin} style={{ display: 'grid', gap: 22 }}>
            <button type="button" className="g-btn" onClick={google}><GoogleIcon /> Continue with Google</button>
            <div className="or">or</div>
            <label className="field"><span>Email</span><input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></label>
            <label className="field"><span>Password</span><input type="password" value={f.password} onChange={set('password')} required autoComplete="current-password" /></label>
            {err && <p className="err">{err}</p>}
            <button className="btn solid" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</button>
            <p className="muted" style={{ fontSize: 14 }}>New staff member? <Link to="/admin/signup" style={{ textDecoration: 'underline' }}>Create an admin account</Link></p>
          </form>
        ) : (
          <form onSubmit={handleSignup} style={{ display: 'grid', gap: 22 }}>
            <label className="field"><span>Full name</span><input value={f.full_name} onChange={set('full_name')} required /></label>
            <label className="field"><span>Email</span><input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></label>
            <label className="field"><span>Password (8+ characters)</span><input type="password" minLength={8} value={f.password} onChange={set('password')} required autoComplete="new-password" /></label>
            <label className="field"><span>Admin invite code</span><input type="password" value={f.code} onChange={set('code')} required /></label>
            {err && <p className="err">{err}</p>}
            <button className="btn solid" disabled={busy}>{busy ? 'Please wait…' : 'Create admin account'}</button>
            <p className="muted" style={{ fontSize: 14 }}>Already have an account? <Link to="/admin/login" style={{ textDecoration: 'underline' }}>Sign in</Link>. Signed up with Google? Sign in, then enter the code to claim admin access.</p>
          </form>
        )}
        <Link to="/" className="muted" style={{ fontSize: 13 }}>← Back to the website</Link>
      </div>
    </div>
  )
}
