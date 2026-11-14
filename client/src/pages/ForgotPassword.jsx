import { useState } from 'react'
import { Link } from 'react-router-dom'
import Split from '../components/Split'
import { api } from '../lib/api'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setBusy(true)
    await api('/auth/forgot', { method: 'POST', body: { email } }).catch(() => {})
    setDone(true); setBusy(false)
  }
  return (
    <section className="sec top">
      <form className="wrap" onSubmit={submit} style={{ maxWidth: 520, display: 'grid', gap: 28 }}>
        <p className="kicker">Account</p>
        <Split as="h1" className="h2" text="Reset your *password*" />
        {done ? <p className="muted">If an account exists for {email}, we’ve emailed a link to reset the password. Check your inbox (and spam).</p> : (
          <>
            <label className="field"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <div className="row"><button className="btn solid" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></div>
          </>
        )}
        <Link to="/login" className="muted" style={{ textDecoration: 'underline' }}>Back to sign in</Link>
      </form>
    </section>
  )
}
