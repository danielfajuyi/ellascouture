import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { naira, ymd } from '../../lib/format'
import { Page, Kpi, Badge, Modal, Fld, Tabs } from '../../components/admin/Ui'

const MILESTONES = ['Pattern drafting', 'Sewing', 'Embellishment', 'Fitting', 'Finishing']

function Form({ orders, onDone }) {
  const [f, setF] = useState({ order_id: '', assignee: '', milestone: MILESTONES[0], due_date: '', labor_cost_ngn: '' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save() { setBusy(true); setErr(''); try { await api('/admin/tasks', { method: 'POST', body: { ...f, order_id: f.order_id || null } }); onDone() } catch (e) { setErr(e.message) } setBusy(false) }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <Fld label="Order"><select value={f.order_id} onChange={set('order_id')}><option value="">No order</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.id.slice(0, 8)} · {o.profiles?.full_name || 'Client'} · {o.products?.name || o.type}</option>)}</select></Fld>
      <div className="row" style={{ gap: 20 }}>
        <Fld label="Assigned to (tailor / artisan)"><input value={f.assignee} onChange={set('assignee')} /></Fld>
        <Fld label="Milestone"><select value={f.milestone} onChange={set('milestone')}>{MILESTONES.map((m) => <option key={m}>{m}</option>)}</select></Fld>
        <Fld label="Deadline"><input type="date" value={f.due_date} onChange={set('due_date')} /></Fld>
        <Fld label="Labor cost (NGN)"><input inputMode="decimal" value={f.labor_cost_ngn} onChange={set('labor_cost_ngn')} /></Fld>
      </div>
      {err && <p className="err">{err}</p>}
      <div><button className="btn solid" disabled={busy || !f.assignee} onClick={save}>Assign task</button></div>
    </div>
  )
}

export default function Tasks() {
  const [tasks, setTasks] = useState([]); const [orders, setOrders] = useState([]); const [who, setWho] = useState('Everyone'); const [open, setOpen] = useState(false); const [err, setErr] = useState('')
  const load = () => Promise.all([api('/admin/tasks'), api('/admin/orders')]).then(([t, o]) => { setTasks(t); setOrders(o) }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const today = ymd(new Date())
  const people = useMemo(() => ['Everyone', ...new Set(tasks.map((t) => t.assignee).filter(Boolean))], [tasks])
  const shown = tasks.filter((t) => who === 'Everyone' || t.assignee === who)
  const openTasks = shown.filter((t) => !t.done)
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today)
  const labor = shown.reduce((s, t) => s + Number(t.labor_cost_ngn || 0), 0)
  const toggle = async (t) => { setErr(''); try { await api(`/admin/tasks/${t.id}`, { method: 'PATCH', body: { done: !t.done } }); load() } catch (e) { setErr(e.message) } }
  const del = async (t) => { if (!confirm('Delete this task?')) return; try { await api(`/admin/tasks/${t.id}`, { method: 'DELETE' }); load() } catch (e) { setErr(e.message) } }

  return (
    <Page kicker="Tailor & artisan assignment" title="Tasks" actions={<button className="btn solid" onClick={() => setOpen(true)}>Assign task</button>}>
      <div className="kpis">
        <Kpi label="Open tasks" value={openTasks.length} />
        <Kpi label="Overdue" value={overdue.length} />
        <Kpi label="Labor cost (listed)" value={naira(labor)} sub="booked to Finance when a task is done" />
      </div>
      <Tabs items={people} value={who} onChange={setWho} />
      {err && <p className="err">{err}</p>}
      <div className="scroll-x"><table className="tbl">
        <thead><tr><th>Done</th><th>Milestone</th><th>Order</th><th>Assigned to</th><th>Deadline</th><th>Labor cost</th><th></th></tr></thead>
        <tbody>{shown.map((t) => (
          <tr key={t.id} style={{ opacity: t.done ? 0.5 : 1 }}>
            <td><input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label="Mark done" /></td>
            <td>{t.milestone}</td>
            <td>{t.orders ? `${t.orders.id.slice(0, 8)} · ${t.orders.profiles?.full_name || ''}` : '—'}</td>
            <td>{t.assignee}</td>
            <td>{t.due_date || '—'} {!t.done && t.due_date && t.due_date < today && <Badge s="low">Overdue</Badge>}</td>
            <td>{naira(t.labor_cost_ngn)}</td>
            <td><button className="pill" onClick={() => del(t)}>Delete</button></td>
          </tr>))}</tbody>
      </table></div>
      {shown.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No tasks yet.</p>}
      <Modal open={open} onClose={() => setOpen(false)} title="Assign a task">{open && <Form orders={orders} onDone={() => { setOpen(false); load() }} />}</Modal>
    </Page>
  )
}
