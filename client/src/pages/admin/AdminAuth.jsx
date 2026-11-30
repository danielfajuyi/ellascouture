import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Btn, Field, Msg } from '../../components/ui/kit'
import { api, setSession } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { GoogleIcon } from '../Login'

export default function AdminAuth({ mode }) {
  const nav = useNavigate()
  const { user, isAdmin, loading, adminLogin, finishMfa, signInWithGoogle, signOut, refreshProfile } = useAuth()
  const loc = useLocation()
  // Two-step: the first step (password or Google) hands us a short-lived ticket; the code completes the sign-in.
  const [ticket, setTicket] = useState(loc.state?.mfa || ''), [code, setCode] = useState(''), [backup, setBackup] = useState(false)
  const { theme, toggle } = useTheme()
  const [f, setF] = useState({ full_name: '', email: '', password: '', code: '' }), [claim, setClaim] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  useEffect(() => { document.body.classList.remove('is-site'); if (!loading && user && isAdmin) nav('/admin', { replace: true }) }, [user, loading, isAdmin])
  const run = async (fn) => { setErr(''); setBusy(true); try { await fn() } catch (e) { setErr(e.message || 'Operation failed') } setBusy(false) }
  const handleLogin = (e) => { e.preventDefault(); run(async () => { const res = await adminLogin(f.email, f.password); if (res?.mfa_required) { setTicket(res.mfa_token); setF((x) => ({ ...x, password: '' })); return } await refreshProfile() }) }
  const submitCode = (c = code) => run(async () => { try { await finishMfa(ticket, c); await refreshProfile() } catch (e) { setCode(''); if (e.code === 'mfa_expired') { setTicket(''); setErr('That sign-in timed out. Please start again.'); return } throw e } })
  const handleSignup = (e) => { e.preventDefault(); run(async () => { const res = await api('/admin-auth/register', { method: 'POST', body: f }); if (res.token) setSession(res.token, res.refresh_token); await refreshProfile() }) }
  const claimAccess = () => run(async () => { await api('/admin-auth/claim', { method: 'POST', body: { code: claim } }); await refreshProfile() })
  const notAdmin = !loading && user && !isAdmin && !ticket
  const pw = (key, label, auto) => <div style={{ position: 'relative' }}><Field label={label} type={show ? 'text' : 'password'} value={f[key]} onChange={set(key)} required autoComplete={auto} minLength={key === 'password' && mode !== 'login' ? 8 : undefined} /><button type="button" className="link" style={{ position: 'absolute', right: 14, top: 18, fontSize: 12, color: 'var(--fg3)' }} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></div>

  return (
    <div className="app" data-area="admin">
      <div className="auth-split" style={{ position: 'relative', zIndex: 1 }}>
        <div className="auth-art">
          <img src="/logo.png" alt="Ella’s Couture" style={{ height: 54, width: 'fit-content', filter: 'invert(1)', mixBlendMode: 'screen' }} />
          <div><div className="ticks" style={{ marginBottom: 28 }} /><h2>The studio, <em>beautifully</em> in order.</h2><p style={{ marginTop: 18, opacity: .7, maxWidth: 420, lineHeight: 1.6 }}>Orders, measurements, invoices and your team, in one calm place.</p></div>
          <small style={{ opacity: .5, letterSpacing: '.2em', textTransform: 'uppercase', fontSize: 11 }}>Ella’s Couture · Studio</small>
        </div>
        <div className="auth-side">
          <button className="icon-bt" onClick={toggle} aria-label="Toggle theme" style={{ position: 'absolute', top: 20, right: 20 }}><Icon n={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <div className="auth-card vs" style={{ '--g': '20px' }}>
            <div><p className="pg-kick">Studio admin</p><h1 className="pg-title" style={{ fontSize: 38 }}>{ticket ? 'Enter your code' : notAdmin ? 'Claim access' : mode === 'login' ? 'Welcome back' : 'Create account'}</h1><p className="pg-sub">{ticket ? (backup ? 'Type one of your backup codes.' : 'Open your authenticator app and type the 6-digit code.') : notAdmin ? `Signed in as ${user.email}` : mode === 'login' ? (new URLSearchParams(loc.search).get('reason') === '2fa' ? 'Please sign in again to continue.' : 'Sign in to the staff portal.') : 'Requires a valid invite code.'}</p></div>
            {ticket ? (
              <form className="vs" onSubmit={(e) => { e.preventDefault(); submitCode() }}>
                <Field label={backup ? 'Backup code' : '6-digit code'} inputMode={backup ? 'text' : 'numeric'} autoComplete="one-time-code" autoFocus maxLength={backup ? 11 : 7} value={code} onChange={(e) => { const v = backup ? e.target.value.replace(/[^\w-]/g, '') : e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (!backup && v.length === 6) submitCode(v) }} />
                <Msg>{err}</Msg>
                <Btn variant="gold" size="lg" block busy={busy} disabled={code.length < 6}>Verify and sign in</Btn>
                <div className="hs mute" style={{ justifyContent: 'space-between', fontSize: 13 }}><button type="button" className="link" onClick={() => { setBackup(!backup); setCode(''); setErr('') }}>{backup ? 'Use my authenticator app' : 'Use a backup code instead'}</button><button type="button" className="link" onClick={() => { setTicket(''); setCode(''); setErr(''); signOut() }}>Start again</button></div>
              </form>
            ) : notAdmin ? (
              <div className="vs"><p className="mute2" style={{ fontSize: 14 }}>This account doesn’t have admin access yet. Enter your invite code to claim it.</p><Field label="Invite code" type="password" value={claim} onChange={(e) => setClaim(e.target.value)} /><Msg>{err}</Msg><div className="hs"><Btn variant="gold" className="sp" busy={busy} disabled={!claim} onClick={claimAccess}>Claim admin access</Btn><Btn onClick={signOut}>Sign out</Btn></div></div>
            ) : mode === 'login' ? (
              <form onSubmit={handleLogin} className="vs">
                <button type="button" className="bt block" onClick={() => signInWithGoogle('/admin')}><GoogleIcon />Continue with Google</button>
                <div className="or">or</div>
                <Field label="Email address" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
                {pw('password', 'Password', 'current-password')}
                <Msg>{err}</Msg>
                <Btn variant="gold" size="lg" block busy={busy}>Sign in</Btn>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="vs">
                <Field label="Full name" value={f.full_name} onChange={set('full_name')} required />
                <Field label="Email address" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
                {pw('password', 'Password (8+ characters)', 'new-password')}
                <Field label="Admin invite code" type="password" value={f.code} onChange={set('code')} required />
                <Msg>{err}</Msg>
                <Btn variant="gold" size="lg" block busy={busy}>Create admin account</Btn>
              </form>
            )}
            {!ticket && <div className="hs mute" style={{ justifyContent: 'space-between', fontSize: 13 }}>{mode === 'login' ? <Link to="/admin/signup">New staff? Create account →</Link> : <Link to="/admin/login">← Back to sign in</Link>}<Link to="/">View site</Link></div>}
          </div>
        </div>
      </div>
    </div>
  )
}
