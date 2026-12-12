import { useState } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { Btn, Field, Msg, PayBar } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'
import { balance, orderNo, orderTitle } from '../../lib/orders'
import { fireConfetti } from '../../components/ui/Confetti'

// Pay the balance (or part of it) with Paystack, or apply a gift card.
export default function PaySheet({ order, deposit = 0, onClose, onDone }) {
  const [amt, setAmt] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [ok, setOk] = useState('')
  if (!order) return <Sheet open={false} />
  const due = balance(order), total = Number(order.total_ngn || 0), paid = Number(order.paid_ngn || 0)
  const amount = Number(amt) || due
  const pay = async () => { setBusy('pay'); setErr(''); try { window.location.href = (await api('/payments/initialize', { method: 'POST', body: { order_id: order.id, amount_ngn: amount } })).authorization_url } catch (e) { setErr(e.message); setBusy('') } }
  const redeem = async () => { setBusy('gift'); setErr(''); setOk(''); try { const r = await api('/gift-cards/redeem', { method: 'POST', body: { code, order_id: order.id } }); setOk(`${naira(r.applied_ngn)} applied from your gift card.`); setCode(''); fireConfetti(); onDone?.() } catch (e) { setErr(e.message) } setBusy('') }
  return (
    <Sheet open onClose={onClose} title="Make a payment" sub={`${orderNo(order)} · ${orderTitle(order)}`}>
      <div className="card flat" style={{ padding: 18, marginBottom: 18 }}>
        <div className="hs"><div className="sp"><div className="mute" style={{ fontSize: 12.5 }}>Balance due</div><b className="serif num" style={{ fontSize: 34 }}>{naira(due)}</b></div><div className="tr mute" style={{ fontSize: 13 }}>{naira(paid)} paid<br />of {naira(total)}</div></div>
        <div style={{ marginTop: 12 }}><PayBar total={total} paid={paid} /></div>
      </div>
      <div className="vs" style={{ '--g': '14px' }}>
        <div className="hs wrapx" style={{ '--g': '8px' }}>
          {deposit > 0 && paid < deposit && deposit < due && <button className={`pick ${Number(amt) === Math.round(deposit - paid) ? 'on' : ''}`} onClick={() => setAmt(String(Math.round(deposit - paid)))}>Deposit · {naira(Math.round(deposit - paid))}</button>}
          <button className={`pick ${!amt ? 'on' : ''}`} onClick={() => setAmt('')}>Full balance</button>
          {due > 1 && <button className={`pick ${Number(amt) === Math.round(due / 2) ? 'on' : ''}`} onClick={() => setAmt(String(Math.round(due / 2)))}>Half · {naira(Math.round(due / 2))}</button>}
        </div>
        <Field label="Or enter an amount" inputMode="decimal" affix="₦" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} hint={`Up to ${naira(due)}`} />
        <Btn variant="gold" size="lg" block busy={busy === 'pay'} disabled={amount <= 0 || amount > due} onClick={pay} icon="card">Pay {naira(Math.min(amount, due))} securely</Btn>
        <p className="mute tc" style={{ fontSize: 12.5 }}>Card, bank transfer or USSD via Paystack. You’ll return here afterwards.</p>
        <div className="stitch" />
        <div className="card-t">Have a gift card?</div>
        <div className="hs" style={{ alignItems: 'flex-start' }}><div className="sp"><Field label="Gift card code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div><Btn style={{ height: 54 }} busy={busy === 'gift'} disabled={!code.trim()} onClick={redeem}>Apply</Btn></div>
        <Msg>{err}</Msg><Msg tone="sage">{ok}</Msg>
      </div>
    </Sheet>
  )
}
