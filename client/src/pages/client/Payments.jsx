import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import InvoicePaper from '../../components/InvoicePaper'
import Icon from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Sheet'
import { Btn, Card, Chip, Empty, Loading, Page, Stat } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { fmtDate, naira } from '../../lib/format'
import { balance, orderNo, orderTitle, payState } from '../../lib/orders'
import { useClient } from './ClientLayout'
import PaySheet from './PaySheet'

export default function Payments() {
  const { dash, reload } = useClient(), [pays, setPays] = useState(null), [inv, setInv] = useState(null), [pay, setPay] = useState(null)
  useEffect(() => { api('/payments/mine').then(setPays).catch(() => setPays([])) }, [])
  if (!dash) return <Page><Loading /></Page>
  const priced = dash.orders.filter((o) => Number(o.total_ngn) > 0 && o.status !== 'cancelled')
  const owed = priced.reduce((s, o) => s + balance(o), 0), paid = priced.reduce((s, o) => s + Number(o.paid_ngn || 0), 0)
  const open = async (o) => setInv(await api(`/orders/${o.id}/invoice`).catch(() => null))
  return (
    <Page kicker="Invoices & receipts" title="Payments">
      <div className="g3" style={{ marginBottom: 20 }}><Stat icon="alert" tone={owed ? 'rose' : 'sage'} label="Balance due" value={owed} money /><Stat icon="check" tone="sage" label="Paid to date" value={paid} money /><Stat icon="gift" tone="gold" label="Gift card balance" value={dash.giftBalance} money foot={<Link className="link" to="/dashboard/gifts">View cards</Link>} /></div>
      <div className="g2" style={{ alignItems: 'start' }}>
        <Card title="Invoices" big>{priced.length === 0 ? <Empty icon="receipt" title="No invoices yet" text="Once your quote is ready, the invoice appears here." /> : priced.map((o) => { const p = payState(o); return (
          <div key={o.id} className="li click" onClick={() => open(o)}><span className="av sm" style={{ '--c': 'var(--t-gold)' }}><Icon n="receipt" size={15} /></span><div className="t"><b>{orderTitle(o)}</b><span>{orderNo(o)} · {naira(o.total_ngn)}</span></div>{balance(o) > 0 ? <Btn size="sm" variant="gold" onClick={(e) => { e.stopPropagation(); setPay(o) }}>Pay</Btn> : <Chip sm tone={p.tone}>{p.label}</Chip>}</div>) })}</Card>
        <Card title="Receipts" big>{!pays ? <Loading rows={2} h={56} /> : pays.length === 0 ? <Empty icon="card" title="No payments yet" /> : pays.map((p) => (
          <Link key={p.reference} to={`/receipt/${p.reference}`} className="li click"><span className="av sm" style={{ '--c': 'var(--t-sage)' }}><Icon n="check" size={15} /></span><div className="t"><b>{naira(p.amount_ngn)}</b><span>{fmtDate(String(p.paid_at).slice(0, 10))} · {p.kind === 'gift_card' ? 'Gift card' : 'Order payment'}</span></div><Icon n="chev-r" size={16} /></Link>))}</Card>
      </div>
      <PaySheet order={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); reload(); api('/payments/mine').then(setPays) }} />
      <Modal open={!!inv} onClose={() => setInv(null)} title="Invoice" sub={inv?.number} foot={inv && <Btn variant="pri" icon="print" onClick={() => window.open(`${location.origin}/invoice/${inv.share_token}`, '_blank')}>Open / print</Btn>}>{inv && <InvoicePaper inv={inv} />}</Modal>
    </Page>
  )
}
