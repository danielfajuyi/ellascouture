import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Menu } from '../../components/ui/Sheet'
import { fireConfetti } from '../../components/ui/Confetti'
import { Avatar, Banner, Btn, Empty, FChips, Loading, Page, SearchBox, Seg } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { STAGES } from '../../lib/constants'
import { daysFrom, downloadCsv, naira } from '../../lib/format'
import { balance, isActive, orderNo, orderTitle } from '../../lib/orders'
import { DueChip, OrderCard, OrderChips, useTeam } from './parts'
import OrderDrawer from './OrderDrawer'
import NewOrder from './NewOrder'

const FILTERS = {
  all: ['All', () => true],
  requests: ['New requests', (o) => o.status === 'requested'],
  awaiting: ['Awaiting payment', (o) => Number(o.total_ngn) > Number(o.paid_ngn || 0) && !['cancelled'].includes(o.status)],
  progress: ['In production', (o) => ['Pattern drafting', 'Sewing', 'Fitting phase', 'Finishing'].includes(o.stage) && isActive(o)],
  ready: ['Ready', (o) => o.stage === 'Ready' && isActive(o)],
  due: ['Due soon', (o) => isActive(o) && o.due_date && daysFrom(o.due_date) <= 7],
  rush: ['Rush', (o) => isActive(o) && o.priority === 'rush'],
}

export default function Orders() {
  const toast = useToast(), team = useTeam(), { can } = useAuth(), full = can('orders')
  const FKEYS = full ? Object.keys(FILTERS) : ['all', 'progress', 'ready', 'due', 'rush'] // no money filters for a tailor
  const [sp, setSp] = useSearchParams()
  const [orders, setOrders] = useState(null), [mats, setMats] = useState([]), [err, setErr] = useState('')
  const [scope, setScope] = useState('active'), [f, setF] = useState(FILTERS[sp.get('f')] ? sp.get('f') : 'all'), [q, setQ] = useState('')
  const [view, setView] = useState(() => localStorage.getItem('ellas-orders-view') || 'cards')
  const [dragId, setDragId] = useState(null), [over, setOver] = useState(null)
  const openId = sp.get('o'), showNew = sp.get('new') === '1'

  const load = () => Promise.all([api('/admin/orders'), api('/admin/materials')]).then(([o, m]) => { setOrders(o); setMats(m); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => { localStorage.setItem('ellas-orders-view', view) }, [view])
  const setParam = (k, v) => setSp((p) => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); return n }, { replace: true })

  const base = useMemo(() => (orders || []).filter((o) => scope === 'all' || (scope === 'active' ? isActive(o) : !isActive(o))), [orders, scope])
  const shown = useMemo(() => base.filter(FILTERS[f][1]).filter((o) => !q || `${orderNo(o)} ${o.profiles?.full_name || ''} ${orderTitle(o)}`.toLowerCase().includes(q.toLowerCase())), [base, f, q])
  const counts = useMemo(() => Object.fromEntries(Object.entries(FILTERS).filter(([k]) => FKEYS.includes(k)).map(([k, [, fn]]) => [k, base.filter(fn).length])), [base])
  const open = orders?.find((o) => o.id === openId)

  async function moveStage(o, stage) {
    if (o.stage === stage) return
    const prev = o.stage
    setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, stage } : x)))
    try {
      await api(`/admin/orders/${o.id}`, { method: 'PATCH', body: { stage } })
      toast(`${orderNo(o)} → ${stage}`, { action: { label: 'Undo', run: async () => { setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, stage: prev } : x))); await api(`/admin/orders/${o.id}`, { method: 'PATCH', body: { stage: prev } }).catch(() => {}) } } })
      if (stage === 'Ready') fireConfetti()
    } catch (e) { setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, stage: prev } : x))); toast(e.message, { tone: 'rose' }) }
  }
  const stageMenu = (o) => <Menu align="right" trigger={<Btn size="sm" variant="soft" icon="swap">Stage</Btn>} items={STAGES.map((s) => ({ label: s, on: s === o.stage, icon: s === o.stage ? 'check' : undefined, onClick: () => moveStage(o, s) }))} />
  const exportCsv = () => downloadCsv('orders.csv', [['Order', 'Customer', 'Piece', 'Total', 'Paid', 'Balance', 'Stage', 'Status', 'Due'], ...shown.map((o) => [orderNo(o), o.profiles?.full_name, orderTitle(o), o.total_ngn, o.paid_ngn, balance(o), o.stage, o.status, o.due_date])])

  return (
    <Page kicker="Orders & bespoke requests" title="Orders" sub={orders ? `${base.length} order${base.length === 1 ? '' : 's'}${full ? ` · ${naira(base.reduce((s, o) => s + balance(o), 0))} outstanding` : ''}` : ' '}
      actions={full && <><Btn variant="ghost" icon="download" onClick={exportCsv} className="hide-m">Export</Btn><Btn variant="gold" icon="plus" onClick={() => setParam('new', '1')}>New order</Btn></>}>
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load orders.">{err}</Banner>}
      <div className="hs wrapx" style={{ marginBottom: 14, '--g': '12px' }}>
        <Seg id="scope" value={scope} onChange={setScope} items={[['active', 'Active'], ['archived', 'Archived'], ['all', 'All']]} />
        <div className="sp" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search order, customer or piece" /></div>
        <Seg id="view" value={view} onChange={setView} items={[['cards', '', 'grid', 'Card view'], ['board', '', 'board', 'Board view'], ['table', '', 'list', 'Table view']]} />
      </div>
      <FChips value={f} onChange={(k) => { setF(k); setParam('f', k === 'all' ? '' : k) }} items={Object.entries(FILTERS).filter(([k]) => FKEYS.includes(k)).map(([k, [l]]) => [k, l, counts[k]])} />
      <div style={{ height: 16 }} />

      {!orders ? <Loading rows={3} h={170} /> : shown.length === 0 ? (
        <Empty icon="orders" title={q || f !== 'all' ? 'No orders match' : 'No orders yet'} text={q || f !== 'all' ? 'Try a different filter or search.' : 'Create an order for a walk-in customer, or wait for a request from the website.'} action={<Btn variant="gold" icon="plus" onClick={() => setParam('new', '1')}>New order</Btn>} />
      ) : view === 'cards' ? (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>{shown.map((o) => <OrderCard key={o.id} o={o} onOpen={() => setParam('o', o.id)} onStage={stageMenu(o)} />)}</div>
      ) : view === 'board' ? (
        <div className="kan">
          {STAGES.map((s) => {
            const col = shown.filter((o) => o.stage === s)
            return (
              <div key={s} className={`kan-col ${over === s ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(s) }} onDragLeave={() => setOver(null)} onDrop={() => { const o = orders.find((x) => x.id === dragId); setOver(null); setDragId(null); o && moveStage(o, s) }}>
                <div className="kan-h">{s}<small>{col.length}</small></div>
                {col.map((o) => <OrderCard key={o.id} o={o} draggable dragging={dragId === o.id} onDragStart={() => setDragId(o.id)} onDragEnd={() => { setDragId(null); setOver(null) }} onOpen={() => setParam('o', o.id)} onStage={stageMenu(o)} />)}
                {col.length === 0 && <p className="mute tc" style={{ fontSize: 12.5, padding: '18px 6px' }}>Drop an order here</p>}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card scrollx" style={{ padding: '18px 0' }}>
          <table className="tbl2">
            <thead><tr><th>Order</th><th>Customer</th><th>Piece</th>{full && <><th className="r">Total</th><th className="r">Balance</th></>}<th>Stage</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>{shown.map((o) => (
              <tr key={o.id} className="click" onClick={() => setParam('o', o.id)}>
                <td><b>{orderNo(o)}</b></td><td><div className="hs"><Avatar name={o.profiles?.full_name} size="sm" />{o.profiles?.full_name || '—'}</div></td><td>{orderTitle(o)}</td>
                {full && <><td className="r num">{o.total_ngn ? naira(o.total_ngn) : '—'}</td><td className="r num" style={{ color: balance(o) > 0 ? 'var(--t-rose)' : undefined }}>{o.total_ngn ? naira(balance(o)) : '—'}</td></>}
                <td>{o.stage}</td><td><DueChip o={o} /></td><td><OrderChips o={o} sm /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}

      {open && <OrderDrawer initialTab={sp.get('t')} order={open} mats={mats} team={team} reload={load} onClose={() => setParam('o', '')} onDeleted={() => { setParam('o', ''); load() }} />}
      {full && <NewOrder open={showNew} onClose={() => setParam('new', '')} onCreated={(o) => { load(); setParam('o', o.id); setParam('new', '') }} />}
    </Page>
  )
}
