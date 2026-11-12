import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'

// Paystack sends people back here after checkout. We ask the API to confirm the payment.
export default function PaymentCallback() {
  const [params] = useSearchParams()
  const reference = params.get('reference') || params.get('trxref')
  const [state, setState] = useState('checking')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!reference) { setState('failed'); return }
    api(`/payments/verify/${reference}`).then((r) => setState(r.status === 'success' ? 'success' : r.status === 'failed' || r.status === 'abandoned' ? 'failed' : 'pending'))
      .catch((e) => { setErr(e.message); setState('failed') })
  }, [reference])

  const text = {
    checking: ['One moment', 'Confirming your payment…'],
    success: ['Thank you', 'Payment received'],
    pending: ['Almost there', 'Your payment is still processing'],
    failed: ['Not completed', 'We could not confirm this payment'],
  }[state]

  return (
    <section className="sec top">
      <div className="wrap" style={{ maxWidth: 640, display: 'grid', gap: 24 }}>
        <p className="kicker">{text[0]}</p>
        <h1 className="h2">{text[1]}</h1>
        {err && <p className="err">{err}</p>}
        {state === 'success' && <p className="muted">Your order or gift card has been updated. A receipt is in your dashboard.</p>}
        {state === 'pending' && <p className="muted">Refresh this page in a minute. If it stays pending, check your dashboard later.</p>}
        {state === 'failed' && <p className="muted">If money left your account, contact us with reference <b>{reference}</b>.</p>}
        <div className="row">
          <Link className="btn solid" to="/dashboard">Go to my dashboard</Link>
          {reference && state === 'success' && <Link className="btn" to={`/receipt/${reference}`}>View receipt</Link>}
        </div>
      </div>
    </section>
  )
}
