import { T, dateIn, fill, foreign, naira } from '../lib/invoiceI18n'

const COLOR = { paid: '#2f7a4c', part: '#a8700c', unpaid: '#b2432b' }
// A printable invoice. The same document for the studio, the customer and the shared link.
// Shown in the invoice's language, with a second currency alongside the naira amounts when one was chosen.
export default function InvoicePaper({ inv, lang }) {
  const L = lang || inv.lang || 'en', t = T[L] || T.en, b = inv.business || {}, cur = inv.currency
  const stamp = { paid: t.stampPaid, part: t.stampPart, unpaid: t.stampUnpaid }[inv.status] || t.stampUnpaid
  const f = (n) => foreign(n, cur, L)
  return (
    <div className="paper" id="invoice-paper" lang={L}>
      <span className="stamp" style={{ '--c': COLOR[inv.status] || COLOR.unpaid }}>{stamp}</span>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div>
          {b.logo ? <img src={b.logo} alt="" style={{ height: 44, marginBottom: 8 }} /> : <h1>{b.name || 'Ella’s Couture'}</h1>}
          {b.logo && <b>{b.name}</b>}
          <div><small>{[b.phone, b.email].filter(Boolean).join(' · ')}</small></div>
          {b.address && <div><small>{b.address}</small></div>}
          {b.tax_id && <div><small>{t.taxId} {b.tax_id}</small></div>}
        </div>
        <div style={{ textAlign: 'right', paddingTop: 36 }}>
          <div style={{ font: '800 12px var(--sans)', letterSpacing: '.22em' }}>{t.invoice}</div>
          <div style={{ font: '700 20px var(--sans)' }}>{inv.number}</div>
          <small>{t.issued} {dateIn(L, inv.issued_on)}{inv.due_on ? <><br />{t.due} {dateIn(L, inv.due_on)}</> : null}</small>
        </div>
      </div>
      <div style={{ marginTop: 26 }}><small style={{ letterSpacing: '.14em', fontWeight: 800 }}>{t.billTo}</small><div style={{ font: '700 16px var(--sans)' }}>{inv.customer?.name}</div>{inv.customer?.phone && <small>{inv.customer.phone}</small>}</div>
      <table>
        <thead><tr><th>{t.item}</th><th className="r">{t.price}</th><th className="r">{t.qty}</th><th className="r">{t.amount}</th>{cur && <th className="r">{cur.code}</th>}</tr></thead>
        <tbody>{inv.items.map((i, k) => (
          <tr key={k}><td><b>{i.name}</b>{(i.fabric || i.colour || i.notes) && <div><small>{[i.fabric, i.colour, i.notes].filter(Boolean).join(' · ')}</small></div>}</td><td className="r">{naira(i.price, L)}</td><td className="r">{i.qty}</td><td className="r">{naira(i.price * i.qty, L)}</td>{cur && <td className="r"><small style={{ color: '#1b1713' }}>{f(i.price * i.qty)}</small></td>}</tr>
        ))}</tbody>
      </table>
      <div className="tot">
        {inv.vat && <div><small>{fill(t.vat, { rate: inv.vat.rate })}</small><small>{naira(inv.vat.amount, L)}</small></div>}
        <div><span>{t.total}</span><b>{naira(inv.total, L)}</b></div>
        {cur && <div><small>{fill(t.approx, { code: cur.code })}</small><small>{f(inv.total)}</small></div>}
        <div><span>{t.paid}</span><span>{naira(inv.paid, L)}</span></div>
        <div className="big"><span>{t.balance}</span><span>{naira(inv.balance, L)}</span></div>
        {cur && <div><small>{fill(t.approx, { code: cur.code })}</small><small>{f(inv.balance)}</small></div>}
      </div>
      {cur && <p style={{ marginTop: 14 }}><small>{fill(t.rateNote, { code: cur.code, rate: Number(cur.rate).toLocaleString('en-GB', { maximumFractionDigits: 2 }), date: cur.rate_on ? fill(t.on, { d: dateIn(L, cur.rate_on) }) : '' })}</small></p>}
      {inv.payments?.length > 0 && <div style={{ marginTop: 18 }}><small style={{ letterSpacing: '.14em', fontWeight: 800 }}>{t.payments}</small>{inv.payments.map((p) => <div key={p.reference} style={{ display: 'flex', justifyContent: 'space-between' }}><small>{dateIn(L, String(p.paid_at).slice(0, 10))} · {p.method || 'paystack'}</small><small>{naira(p.amount_ngn, L)}</small></div>)}</div>}
      {inv.bank && inv.balance > 0 && <div className="bank"><b>{t.bank}</b><br />{inv.bank.bank_name} · {inv.bank.account_name}<br /><b style={{ fontSize: 17, letterSpacing: '.08em' }}>{inv.bank.account_number}</b></div>}
      <p style={{ marginTop: 22 }}><small>{inv.terms}{inv.terms && inv.footer_note ? ' · ' : ''}{inv.footer_note}</small></p>
    </div>
  )
}
