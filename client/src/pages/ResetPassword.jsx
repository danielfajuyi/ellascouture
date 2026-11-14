import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Split from '../components/Split'
import { api } from '../lib/api'

// The link in the reset email brings people here with a one-time token after the #.
export default function ResetPassword() {
  const [token, setTokenState] = useState('')
  const [linkError, setLinkError] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const e = h.get('error_description')
    if (e) setLinkError(decodeURIComponent(e.replace(/\+/g, ' ')))
    else if (h.get('access_token')) setTokenState(h.get('access_token'))
    else setLinkError('Open the reset link from your email to continue.')
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await api('/auth/reset', { method: 'POST', body: { access_token: token, password } }); setDone(true) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <section className="sec top">
      <form className="wrap" onSubmit={submit} style={{ maxWidth: 520, display: 'grid', gap: 28 }}>
        <p className="kicker">Account</p>
        <Split as="h1" className="h2" text="Choose a new *password*" />
        {done ? <p>Your password has been changed. <Link to="/login" style={{ textDecoration: 'underline' }}>Sign in</Link></p>
          : linkError ? <p className="err">{linkError} <Link to="/forgot-password" style={{ textDecoration: 'underline' }}>Request a new link</Link></p> : (
            <>
              <label className="field"><span>New password (6+ characters)</span><input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" /></label>
              {err && <p className="err">{err}</p>}
              <div className="row"><button className="btn solid" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button></div>
            </>
          )}
      </form>
    </section>
  )
}
