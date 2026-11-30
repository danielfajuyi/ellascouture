import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.4-4.7 7l7.3 5.7c4.3-4 6.8-9.9 6.8-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.7 2.2-8.6 2.2-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}

export default function Login() {
  const nav = useNavigate()
  const loc = useLocation()
  const { user, isAdmin, loading, login, signup, signInWithGoogle } = useAuth()
  const { theme, toggle } = useTheme()
  const from = loc.state?.from
  const [mode, setMode] = useState('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)

  useEffect(() => {
    const q = new URLSearchParams(loc.search)
    const urlErr = q.get('error')
    if (urlErr) setErr(decodeURIComponent(urlErr))
  }, [loc.search])

  useEffect(() => {
    if (!loading && user) {
      // Never send a client to /admin even if `from` was set to it (e.g. by a stale redirect).
      const dest = isAdmin ? '/admin' : '/dashboard'
      const safe = from && !from.startsWith('/admin') ? from : dest
      nav(safe, { replace: true })
    }
  }, [user, loading, isAdmin])

  async function submit(e) {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true)
    try {
      if (mode === 'in') {
        const res = await login(email, password)
        if (res?.mfa_required) { nav('/admin/login', { state: { mfa: res.mfa_token }, replace: true }); return }
        // After login the useEffect above handles the redirect by role.
      } else {
        await signup({ full_name: name, email, password })
        // Clients always land on /dashboard after sign-up — never follow a stale `from` pointing at /admin.
        nav('/dashboard', { replace: true })
      }
    } catch (x) {
      setErr(x.message || 'Authentication failed')
    }
    setBusy(false)
  }

  const switchMode = () => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setInfo('') }

  return (
    <div className="auth-split">
      <div className="auth-art">
        <Link to="/"><img src="/logo.png" alt="Ella’s Couture" style={{ height: 54, filter: 'invert(1)', mixBlendMode: 'screen' }} /></Link>
        <div><div className="ticks" style={{ marginBottom: 28 }} /><h2>Your story, <em>stitched</em> to fit.</h2><p style={{ marginTop: 18, opacity: .7, maxWidth: 420, lineHeight: 1.6 }}>Track every stage of your piece, keep your measurements safe, and pay your way, all in one place.</p></div>
        <small style={{ opacity: .5, letterSpacing: '.2em', textTransform: 'uppercase', fontSize: 11 }}>Bespoke · Made to measure · Abuja</small>
      </div>
      <div className="auth-side">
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

        {/* Panel */}
        <div className="auth-panel">
          {/* Header */}
          <div>
            <p className="kicker" style={{ marginBottom: 8 }}>{mode === 'in' ? 'Welcome back' : 'Create account'}</p>
            <h1 className="auth-title">
              {mode === 'in' ? 'Sign in' : 'Join '}
              {mode === 'up' && <span style={{ fontStyle: 'italic', color: 'var(--gold)' }}>Ella's</span>}
            </h1>
            <p className="auth-sub">{mode === 'in' ? 'Access your orders, fittings & more' : 'Start your bespoke journey'}</p>
          </div>

          {/* Google */}
          <button type="button" className="g-btn" onClick={() => signInWithGoogle(from)}>
            <GoogleIcon /> Continue with Google
          </button>

          <div className="or">or</div>

          <form onSubmit={submit} style={{ display: 'grid', gap: 20 }}>
            {mode === 'up' && (
              <label className="field">
                <span>Full name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Your full name" />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" />
            </label>
            <label className="field">
              <span>Password{mode === 'up' && ' (6+ characters)'}</span>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPw ? 'text' : 'password'}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'in' ? 'Your password' : 'Choose a password'}
                  style={{ paddingRight: 56 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  style={{ position: 'absolute', right: 0, bottom: 12, background: 'none', border: 0, color: 'inherit', opacity: .5, cursor: 'pointer', fontSize: 12, letterSpacing: '.1em' }}
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            {mode === 'in' && (
              <div style={{ marginTop: -8 }}>
                <Link to="/forgot-password" style={{ fontSize: 13, opacity: .6, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  Forgot password?
                </Link>
              </div>
            )}

            {err && <p className="err">{err}</p>}
            {info && <p className="ok">{info}</p>}

            <button className="btn solid" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
              {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        </div>

        {/* Switch mode */}
        <p style={{ textAlign: 'center', fontSize: 14, opacity: .7 }}>
          {mode === 'in' ? "Don't have an account?" : 'Already have an account?'}
          {' '}
          <button
            type="button"
            onClick={switchMode}
            style={{ background: 'none', border: 0, color: 'var(--gold)', cursor: 'pointer', fontSize: 'inherit', fontWeight: 500, textDecoration: 'underline', textUnderlineOffset: 3 }}
          >
            {mode === 'in' ? 'Sign up' : 'Sign in'}
          </button>
        </p>

        <p style={{ textAlign: 'center', fontSize: 13, opacity: .5 }}>
          <Link to="/">← Back to Ella's Couture</Link>
        </p>
      </div>
      </div>
    </div>
  )
}
