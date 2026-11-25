import { fmtDate, naira } from '../lib/format'

const STAMP = { paid: ['PAID', 'var(--t-sage)'], part: ['PART-PAID', 'var(--t-amber)'], unpaid: ['UNPAID', 'var(--t-rose)'] }
// A printable invoice. Same document for the studio, the customer and the shared link.
export default function InvoicePaper({ inv }) {
  const [label, color] = STAMP[inv.status] || STAMP.unpaid
  const b = inv.business || {}
  return (
    <div className="paper" id="invoice-paper">
      <span className="stamp" style={{ '--c': color.replace('var(--t-sage)', '#2f7a4c').replace('var(--t-amber)', '#a8700c').replace('var(--t-rose)', '#b2432b') }}>{label}</span>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div>
          {b.logo ? <img src={b.logo} alt="" style={{ height: 44, marginBottom: 8 }} /> : <h1>{b.name || 'Ella’s Couture'}</h1>}
          {b.logo && <b>{b.name}</b>}
          <div><small>{[b.phone, b.email].filter(Boolean).join(' · ')}</small></div>
          {b.address && <div><small>{b.address}</small></div>}
          {b.tax_id && <div><small>Tax ID {b.tax_id}</small></div>}
        </div>
        <div style={{ textAlign: 'right', paddingTop: 36 }}>
          <div style={{ font: '800 12px var(--sans)', letterSpacing: '.22em' }}>INVOICE</div>
          <div style={{ font: '700 20px var(--sans)' }}>{inv.number}</div>
          <small>Issued {fmtDate(inv.issued_on)}{inv.due_on ? <><br />Due {fmtDate(inv.due_on)}</> : null}</small>
        </div>
      </div>
      <div style={{ marginTop: 26 }}><small style={{ letterSpacing: '.14em', fontWeight: 800 }}>BILL TO</small><div style={{ font: '700 16px var(--sans)' }}>{inv.customer?.name}</div>{inv.customer?.phone && <small>{inv.customer.phone}</small>}</div>
      <table>
        <thead><tr><th>Item</th><th className="r">Price</th><th className="r">Qty</th><th className="r">Amount</th></tr></thead>
        <tbody>{inv.items.map((i, k) => (
          <tr key={k}><td><b>{i.name}</b>{(i.fabric || i.colour || i.notes) && <div><small>{[i.fabric, i.colour, i.notes].filter(Boolean).join(' · ')}</small></div>}</td><td className="r">{naira(i.price)}</td><td className="r">{i.qty}</td><td className="r">{naira(i.price * i.qty)}</td></tr>
        ))}</tbody>
      </table>
      <div className="tot">
        {inv.vat && <div><small>VAT ({inv.vat.rate}%, included)</small><small>{naira(inv.vat.amount)}</small></div>}
        <div><span>Total</span><b>{naira(inv.total)}</b></div>
        <div><span>Paid</span><span>{naira(inv.paid)}</span></div>
        <div className="big"><span>Balance due</span><span>{naira(inv.balance)}</span></div>
      </div>
      {inv.payments?.length > 0 && <div style={{ marginTop: 18 }}><small style={{ letterSpacing: '.14em', fontWeight: 800 }}>PAYMENTS RECEIVED</small>{inv.payments.map((p) => <div key={p.reference} style={{ display: 'flex', justifyContent: 'space-between' }}><small>{fmtDate(String(p.paid_at).slice(0, 10))} · {p.method || 'paystack'}</small><small>{naira(p.amount_ngn)}</small></div>)}</div>}
      {inv.bank && inv.balance > 0 && <div className="bank"><b>Pay by bank transfer</b><br />{inv.bank.bank_name} · {inv.bank.account_name}<br /><b style={{ fontSize: 17, letterSpacing: '.08em' }}>{inv.bank.account_number}</b></div>}
      <p style={{ marginTop: 22 }}><small>{inv.terms}{inv.terms && inv.footer_note ? ' · ' : ''}{inv.footer_note}</small></p>
    </div>
  )
}
