import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Split from '../components/Split'
import { useAuth } from '../context/AuthContext'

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
  const from = loc.state?.from
  const [mode, setMode] = useState('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  // Once signed in (and the profile is loaded), go where they were headed.
  useEffect(() => {
    if (!loading && user) nav(from || (isAdmin ? '/admin' : '/dashboard'), { replace: true })
  }, [user, loading, isAdmin])

  async function submit(e) {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true)
    try {
      if (mode === 'in') {
        await login(email, password)
      } else {
        await signup({ full_name: name, email, password })
      }
    } catch (x) {
      setErr(x.message || 'Authentication failed')
    }
    setBusy(false)
  }

  return (
    <section className="sec top">
      <form className="wrap" onSubmit={submit} style={{ maxWidth: 520, display: 'grid', gap: 28 }}>
        <p className="kicker">{mode === 'in' ? 'Welcome back' : 'Create account'}</p>
        <Split as="h1" className="h2" text={mode === 'in' ? 'Sign *in*' : 'Join *Ella’s*'} key={mode} />
        <button type="button" className="g-btn" onClick={() => signInWithGoogle(from)}><GoogleIcon /> Continue with Google</button>
        <div className="or">or</div>
        {mode === 'up' && <label className="field"><span>Full name</span><input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" /></label>}
        <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label className="field"><span>Password {mode === 'up' && '(6+ characters)'}</span><input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
        {err && <p className="err">{err}</p>}
        {info && <p>{info}</p>}
        <div className="row">
          <button className="btn solid" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
          <button type="button" className="btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setInfo('') }}>{mode === 'in' ? 'Create an account' : 'I have an account'}</button>
        </div>
      </form>
    </section>
  )
}
