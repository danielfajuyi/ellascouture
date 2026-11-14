import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, setSession } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { GoogleIcon } from '../Login'

export default function AdminAuth({ mode }) {
  const nav = useNavigate()
  const { user, isAdmin, loading, login, signInWithGoogle, signOut, refreshProfile } = useAuth()
  const { theme, toggle } = useTheme()
  const [f, setF] = useState({ full_name: '', email: '', password: '', code: '' })
  const [claim, setClaim] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (!loading && user && isAdmin) nav('/admin', { replace: true })
  }, [user, loading, isAdmin])

  async function run(fn) {
    setErr('')
    setBusy(true)
    try { await fn() } catch (e) { setErr(e.message || 'Operation failed') }
    setBusy(false)
  }

  const handleLogin = (e) => {
    e.preventDefault()
    run(async () => { await login(f.email, f.password); await refreshProfile() })
  }

  const handleSignup = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api('/admin-auth/register', { method: 'POST', body: f })
      if (res.token) setSession(res.token, res.refresh_token)
      await refreshProfile()
    })
  }

  const claimAccess = () =>
    run(async () => { await api('/admin-auth/claim', { method: 'POST', body: { code: claim } }); await refreshProfile() })

  const google = () => signInWithGoogle('/admin')

  const signedInNotAdmin = !loading && user && !isAdmin

  return (
    <div className="auth-wrap">
      {/* Theme toggle */}
      <button
        onClick={toggle}
        aria-label="Toggle theme"
        style={{ position: 'fixed', top: 24, right: 24, background: 'none', border: '1px solid var(--line2)', borderRadius: 999, padding: '8px 16px', color: 'inherit', cursor: 'pointer', fontSize: 13, letterSpacing: '.1em' }}
      >
        {theme === 'dark' ? '☀︎ Light' : '☽ Dark'}
      </button>

      <div className="auth-card">
        {/* Logo */}
        <div style={{ textAlign: 'center' }}>
          <img src="/logo.png" alt="Ella's Couture" className="auth-logo" style={{ margin: '0 auto', height: 80 }} />
        </div>

        <div className="auth-panel">
          <div>
            <p className="kicker" style={{ marginBottom: 8 }}>Studio Admin</p>
            <h1 className="auth-title">
              {mode === 'login' ? 'Admin sign in' : 'Create admin account'}
            </h1>
            <p className="auth-sub">
              {mode === 'login' ? 'Ella\'s Couture staff portal' : 'Requires a valid invite code'}
            </p>
          </div>

          {signedInNotAdmin ? (
            <div style={{ display: 'grid', gap: 20 }}>
              <p style={{ fontSize: 14, opacity: .75, lineHeight: 1.6 }}>
                You're signed in as <strong>{user.email}</strong>, but this account doesn't have admin access. Enter your invite code below to claim it.
              </p>
              <label className="field">
                <span>Invite code</span>
                <input type="password" value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="••••••••" />
              </label>
              {err && <p className="err">{err}</p>}
              <div className="row" style={{ gap: 12 }}>
                <button className="btn solid" disabled={busy || !claim} onClick={claimAccess} style={{ flex: 1 }}>
                  {busy ? 'Claiming…' : 'Claim admin access'}
                </button>
                <button className="btn" onClick={signOut}>Sign out</button>
              </div>
            </div>
          ) : mode === 'login' ? (
            <form onSubmit={handleLogin} style={{ display: 'grid', gap: 20 }}>
              <button type="button" className="g-btn" onClick={google}>
                <GoogleIcon /> Continue with Google
              </button>
              <div className="or">or</div>
              <label className="field">
                <span>Email address</span>
                <input type="email" value={f.email} onChange={set('email')} required autoComplete="email" placeholder="admin@ellascouture.com" />
              </label>
              <label className="field">
                <span>Password</span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={f.password}
                    onChange={set('password')}
                    required
                    autoComplete="current-password"
                    placeholder="Your password"
                    style={{ paddingRight: 56 }}
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    style={{ position: 'absolute', right: 0, bottom: 12, background: 'none', border: 0, color: 'inherit', opacity: .5, cursor: 'pointer', fontSize: 12 }}>
                    {showPw ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>
              {err && <p className="err">{err}</p>}
              <button className="btn solid" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} style={{ display: 'grid', gap: 20 }}>
              <label className="field">
                <span>Full name</span>
                <input value={f.full_name} onChange={set('full_name')} required placeholder="Your full name" />
              </label>
              <label className="field">
                <span>Email address</span>
                <input type="email" value={f.email} onChange={set('email')} required autoComplete="email" placeholder="you@ellascouture.com" />
              </label>
              <label className="field">
                <span>Password (8+ characters)</span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPw ? 'text' : 'password'}
                    minLength={8}
                    value={f.password}
                    onChange={set('password')}
                    required
                    autoComplete="new-password"
                    placeholder="Choose a strong password"
                    style={{ paddingRight: 56 }}
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    style={{ position: 'absolute', right: 0, bottom: 12, background: 'none', border: 0, color: 'inherit', opacity: .5, cursor: 'pointer', fontSize: 12 }}>
                    {showPw ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>
              <label className="field">
                <span>Admin invite code</span>
                <input type="password" value={f.code} onChange={set('code')} required placeholder="••••••••" />
              </label>
              {err && <p className="err">{err}</p>}
              <button className="btn solid" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
                {busy ? 'Creating account…' : 'Create admin account'}
              </button>
            </form>
          )}
        </div>

        {/* Footer links */}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, opacity: .6 }}>
          {mode === 'login'
            ? <Link to="/admin/signup">New staff? Create account →</Link>
            : <Link to="/admin/login">← Back to sign in</Link>
          }
          <Link to="/">View site</Link>
        </div>
      </div>
    </div>
  )
}
