import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import InvoicePaper from '../../components/InvoicePaper'
import { Modal } from '../../components/ui/Sheet'
import { Avatar, Btn, Chip, Empty, FChips, Loading, Page, SearchBox, Stat } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { daysFrom, downloadCsv, fmtDate, naira, waLink } from '../../lib/format'
import { balance, orderNo, orderTitle, payState } from '../../lib/orders'

// Every priced order is an invoice. Open one to share it by link, WhatsApp or print.
export default function Invoices() {
  const toast = useToast(), [sp, setSp] = useSearchParams()
  const [orders, setOrders] = useState(null), [f, setF] = useState(sp.get('f') || 'all'), [q, setQ] = useState(''), [inv, setInv] = useState(null), [prefix, setPrefix] = useState('EC')
  useEffect(() => { api('/admin/orders').then((o) => setOrders(o.filter((x) => Number(x.total_ngn) > 0 && x.status !== 'cancelled'))); api('/admin/settings').then((s) => setPrefix(s.invoice?.prefix || 'EC')).catch(() => {}) }, [])
  const num = (o) => `${prefix}-${String(o.order_no || 0).padStart(4, '0')}`
  const overdue = (o) => balance(o) > 0 && o.due_date && daysFrom(o.due_date) < 0
  const F = { all: ['All', () => true], unpaid: ['Unpaid', (o) => payState(o).k === 'unpaid'], part: ['Part-paid', (o) => payState(o).k === 'part'], overdue: ['Overdue', overdue], paid: ['Paid', (o) => payState(o).k === 'paid'] }
  const shown = useMemo(() => (orders || []).filter(F[f]?.[1] || (() => true)).filter((o) => !q || `${num(o)} ${o.profiles?.full_name}`.toLowerCase().includes(q.toLowerCase())), [orders, f, q, prefix])
  const open = async (o) => { try { setInv({ ...(await api(`/admin/invoice/${o.id}`)), phone: o.profiles?.phone, name: o.profiles?.full_name }) } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const sum = (fn) => (orders || []).filter(fn).reduce((s, o) => s + balance(o), 0)
  const link = inv ? `${location.origin}/invoice/${inv.share_token}` : ''
  return (
    <Page kicker="Money in" title="Invoices" sub="Every priced order has an invoice. Share it, or print it as a PDF." actions={<Btn variant="ghost" icon="download" onClick={() => downloadCsv('invoices.csv', [['Invoice', 'Customer', 'Total', 'Paid', 'Balance', 'Due'], ...shown.map((o) => [num(o), o.profiles?.full_name, o.total_ngn, o.paid_ngn, balance(o), o.due_date])])}>Export</Btn>}>
      <div className="g3" style={{ marginBottom: 20 }}>
        <Stat icon="alert" tone="rose" label="Outstanding" value={sum(() => true)} money />
        <Stat icon="clock" tone="amber" label="Overdue" value={sum(overdue)} money foot={`${(orders || []).filter(overdue).length} invoices`} />
        <Stat icon="check" tone="sage" label="Paid in full" value={(orders || []).filter((o) => payState(o).k === 'paid').length} foot="invoices" />
      </div>
      <div style={{ marginBottom: 12 }}><SearchBox value={q} onChange={setQ} placeholder="Search invoice number or customer" /></div>
      <FChips value={f} onChange={(k) => { setF(k); setSp(k === 'all' ? {} : { f: k }, { replace: true }) }} items={Object.entries(F).map(([k, [l, fn]]) => [k, l, (orders || []).filter(fn).length])} />
      <div style={{ height: 14 }} />
      {!orders ? <Loading /> : shown.length === 0 ? <Empty icon="receipt" title="No invoices here" text="Price an order and its invoice appears automatically." /> : (
        <div className="card scrollx" style={{ padding: '18px 0' }}>
          <table className="tbl2"><thead><tr><th>Invoice</th><th>Customer</th><th>Piece</th><th className="r">Total</th><th className="r">Balance</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>{shown.map((o) => { const p = payState(o); return (
              <tr key={o.id} className="click" onClick={() => open(o)}><td><b>{num(o)}</b></td><td><div className="hs"><Avatar name={o.profiles?.full_name} size="sm" />{o.profiles?.full_name}</div></td><td className="mute2">{orderTitle(o)}</td><td className="r num">{naira(o.total_ngn)}</td><td className="r num" style={{ color: balance(o) ? 'var(--t-rose)' : undefined }}>{naira(balance(o))}</td><td>{o.due_date ? fmtDate(o.due_date, { day: 'numeric', month: 'short' }) : '—'}</td><td>{overdue(o) ? <Chip sm tone="t-rose">Overdue</Chip> : <Chip sm tone={p.tone}>{p.label}</Chip>}</td></tr>) })}</tbody></table>
        </div>
      )}
      <Modal open={!!inv} onClose={() => setInv(null)} title="Invoice" sub={inv?.number}
        foot={<><Btn variant="ghost" icon="copy" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied') }}>Copy link</Btn>{inv?.phone && <a className="bt" href={waLink(inv.phone, `Hello ${inv.name?.split(' ')[0]}, here is your invoice ${inv.number}: ${link}`)} target="_blank" rel="noreferrer"><Icon n="whatsapp" />WhatsApp</a>}<Btn variant="pri" icon="print" onClick={() => window.open(link, '_blank')}>Open / print</Btn></>}>
        {inv && <InvoicePaper inv={inv} />}
      </Modal>
    </Page>
  )
}
