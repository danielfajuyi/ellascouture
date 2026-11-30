import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Avatar, Chip, PayBar, Select, cx } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../lib/api'
import { naira } from '../../lib/format'
import { balance, dueInfo, orderNo, orderTitle, payState, statusChip } from '../../lib/orders'

export const DueChip = ({ o }) => { const d = dueInfo(o); return d ? <span className={cx('due', d.tone)} style={{ '--c': undefined }}><Icon n="clock" />{d.label}</span> : null }

export function OrderChips({ o, sm }) {
  const { can } = useAuth(), p = payState(o), s = statusChip(o)
  return <>{o.status !== 'cancelled' && can('orders') && <Chip sm={sm} tone={p.tone}>{p.label}</Chip>}<Chip sm={sm} tone={s.tone} dot>{s.label}</Chip></>
}

// The order card used on the Orders page, dashboard and customer profile.
export function OrderCard({ o, onOpen, onStage, draggable, onDragStart, onDragEnd, dragging }) {
  const total = Number(o.total_ngn || 0), paid = Number(o.paid_ngn || 0)
  return (
    <article className={cx('card hover oc', draggable && 'kan-card', dragging && 'drag')} draggable={draggable} onDragStart={onDragStart} onDragEnd={onDragEnd} onClick={() => onOpen(o)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(o)}>
      <div className="oc-top"><span className="oc-code">{orderNo(o)}</span>{o.priority === 'rush' && <span className="rush"><Icon n="flame" />Rush</span>}<span className="sp" /><DueChip o={o} /></div>
      <h4>{orderTitle(o)}</h4>
      <div className="hs wrapx" style={{ '--g': '6px' }}><OrderChips o={o} sm /></div>
      <div className="oc-meta"><Avatar name={o.profiles?.full_name} size="sm" /><span className="ellip">{o.profiles?.full_name || 'Customer'}</span></div>
      {total > 0 && <div className="oc-pay"><div className="hs"><span className="sp"><b className="num">{naira(paid)}</b> of {naira(total)}</span>{balance(o) > 0 && <span style={{ color: 'var(--t-rose)', fontWeight: 700 }}>{naira(balance(o))} due</span>}</div><PayBar total={total} paid={paid} /></div>}
      {onStage && <div className="oc-foot" onClick={(e) => e.stopPropagation()}>{o.assigned_to ? <><Avatar name={o.assigned_to} size="sm" tone="sky" /><span className="mute ellip" style={{ fontSize: 12.5 }}>{o.assigned_to}</span></> : <span className="mute" style={{ fontSize: 12.5 }}>Unassigned</span>}<span className="sp" />{onStage}</div>}
    </article>
  )
}

// Customer picker (loads customers once). value = client id.
export function CustomerSelect({ value, onChange, label = 'Customer', allowNone }) {
  const [list, setList] = useState([])
  useEffect(() => { api('/admin/clients').then((d) => setList(d.filter((c) => c.role !== 'admin'))).catch(() => {}) }, [])
  return <Select label={label} value={value || ''} onChange={(e) => onChange(e.target.value, list.find((c) => c.id === e.target.value))}>
    <option value="">{allowNone ? 'No customer' : 'Choose a customer…'}</option>
    {list.map((c) => <option key={c.id} value={c.id}>{c.full_name || 'Unnamed'}{c.phone ? ` · ${c.phone}` : ''}</option>)}
  </Select>
}

export function useTeam() {
  const [team, setTeam] = useState([])
  useEffect(() => { api('/admin/team').then(setTeam).catch(() => {}) }, [])
  return team.filter((t) => t.active !== false)
}

export const STATUSES = [['requested', 'New request'], ['quoted', 'Quoted'], ['pending_payment', 'Awaiting payment'], ['deposit_paid', 'Deposit paid'], ['paid', 'Paid'], ['confirmed', 'In production'], ['completed', 'Delivered'], ['cancelled', 'Cancelled']]
