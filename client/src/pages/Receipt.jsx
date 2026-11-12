import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { naira } from '../lib/format'

// Printable receipt. Use "Print / Save as PDF" in the browser.
export default function Receipt() {
  const { reference } = useParams()
  const [p, setP] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { api(`/payments/receipt/${reference}`).then(setP).catch((e) => setErr(e.message)) }, [reference])

  const what = p?.kind === 'gift_card' ? `Gift card ${p.gift_cards?.code || ''}` : (p?.orders?.products?.name || (p?.orders?.type === 'custom' ? 'Custom order' : 'Order'))
  return (
    <div style={{ background: '#fff', minHeight: '100vh', padding: 24 }}>
      <div className="receipt">
        {err && <p>{err}</p>}
        {!p && !err && <p>Loading…</p>}
        {p && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div><div style={{ font: "italic 400 32px 'Bodoni Moda', serif" }}>Ella’s Couture</div><div>...simply adorable</div></div>
              <div style={{ textAlign: 'right' }}><b>RECEIPT</b><br />{p.reference}<br />{new Date(p.paid_at).toLocaleDateString()}</div>
            </div>
            <hr style={{ margin: '28px 0', border: 0, borderTop: '1px solid #ddd' }} />
            <p><b>Billed to</b><br />{p.customer?.name}<br />{p.customer?.email}</p>
            <table style={{ width: '100%', margin: '28px 0', borderCollapse: 'collapse' }}>
              <thead><tr><th style={{ textAlign: 'left', padding: '8px 0', borderBottom: '1px solid #ddd' }}>Description</th><th style={{ textAlign: 'right', padding: '8px 0', borderBottom: '1px solid #ddd' }}>Amount</th></tr></thead>
              <tbody><tr><td style={{ padding: '12px 0' }}>{what}</td><td style={{ textAlign: 'right' }}>{naira(p.amount_ngn)}</td></tr></tbody>
            </table>
            <p style={{ textAlign: 'right', fontSize: 18 }}><b>Total paid: {naira(p.amount_ngn)}</b></p>
            <p style={{ color: '#666', fontSize: 12 }}>Paid by card or bank via Paystack. [Add business name, address and tax number as required]</p>
          </>
        )}
        <div className="noprint" style={{ marginTop: 32, display: 'flex', gap: 12 }}>
          <button className="btn solid" style={{ background: '#111', color: '#fff' }} onClick={() => window.print()}>Print / Save as PDF</button>
          <Link className="btn" style={{ color: '#111' }} to="/dashboard">Back</Link>
        </div>
      </div>
    </div>
  )
}
