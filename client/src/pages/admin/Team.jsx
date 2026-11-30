import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, Select, Stat, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ROLES } from '../../lib/constants'
import { daysFrom, fmtDate, naira, waLink } from '../../lib/format'
import { orderNo } from '../../lib/orders'

export default function Team() {
  const { can, staff } = useAuth(), manage = can('team.manage'), seeMembers = manage || can('tasks.view'), canTick = manage || can('tasks.mine')
  const toast = useToast(), [tab, setTab] = useState(seeMembers ? 'members' : 'tasks'), [team, setTeam] = useState(null), [tasks, setTasks] = useState(null), [orders, setOrders] = useState([]), [edit, setEdit] = useState(null), [task, setTask] = useState(null), [err, setErr] = useState('')
  const load = () => { api('/admin/team').then(setTeam).catch((e) => setErr(e.message)); api('/admin/tasks').then(setTasks).catch(() => setTasks([])) }
  useEffect(() => { load(); if (manage) api('/admin/orders').then(setOrders).catch(() => {}) }, [])
  const saveM = async () => { try { await api(edit.id ? `/admin/team/${edit.id}` : '/admin/team', { method: edit.id ? 'PATCH' : 'POST', body: edit }); toast('Saved'); setEdit(null); load() } catch (e) { setEdit({ ...edit, err: e.message }) } }
  const delM = async () => { if (!confirm(`Remove ${edit.name}?`)) return; await api(`/admin/team/${edit.id}`, { method: 'DELETE' }); setEdit(null); load() }
  const saveT = async () => { try { await api('/admin/tasks', { method: 'POST', body: { ...task, order_id: task.order_id || null, labor_cost_ngn: Number(task.labor_cost_ngn) || 0, due_date: task.due_date || null } }); toast('Task added'); setTask(null); load() } catch (e) { setTask({ ...task, err: e.message }) } }
  const toggle = async (t) => { await api(`/admin/tasks/${t.id}`, { method: 'PATCH', body: { done: !t.done } }); load() }
  const open = (tasks || []).filter((t) => !t.done), done = (tasks || []).filter((t) => t.done)
  return (
    <Page kicker="Your atelier team" title={staff === 'tailor' ? 'My tasks' : 'Team'} sub={staff === 'tailor' ? 'What you have been asked to do.' : 'Add people, assign orders and tasks, and see who is carrying what.'} actions={manage && <>{tab === 'tasks' ? <Btn variant="gold" icon="plus" onClick={() => setTask({ title: '', milestone: 'Sewing', assignee: '', order_id: '', due_date: '', labor_cost_ngn: '' })}>Task</Btn> : <Btn variant="gold" icon="plus" onClick={() => setEdit({ name: '', role: 'Tailor', phone: '', email: '' })}>Add member</Btn>}</>}>
      {err && <Msg>{err}</Msg>}
      <TabBar id="tm" value={tab} onChange={setTab} items={[...(seeMembers ? [['members', 'Members', team?.length || '']] : []), ['tasks', 'Tasks', open.length || '']]} />
      {tab === 'members' && (!team ? <Loading rows={2} h={150} /> : team.length === 0 ? <Empty icon="team" title="Add your first team member" text="Tailors, cutters, embroiderers… then assign orders to them." action={<Btn variant="gold" icon="plus" onClick={() => setEdit({ name: '', role: 'Tailor', phone: '', email: '' })}>Add member</Btn>} /> : (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(290px,1fr))' }}>{team.map((m) => (
          <Card key={m.id} className={manage ? 'hover' : ''} onClick={() => manage && setEdit({ ...m })} style={{ opacity: m.active === false ? 0.55 : 1 }}>
            <div className="hs"><Avatar name={m.name} size="lg" /><div className="sp" style={{ minWidth: 0 }}><b style={{ fontSize: 16 }} className="ellip">{m.name}</b><div className="mute">{m.role || 'Team member'}</div></div>{m.phone && <a className="icon-bt" style={{ width: 38, height: 38 }} href={waLink(m.phone)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}><Icon n="whatsapp" size={17} /></a>}</div>
            <div className="g3" style={{ marginTop: 16, gap: 8, gridTemplateColumns: 'repeat(3,1fr)' }}>{[['Orders', m.active_orders], ['Tasks', m.open_tasks], ['Late', m.overdue]].map(([l, v]) => <div key={l} className="card flat tc" style={{ padding: 10 }}><b className="serif" style={{ fontSize: 24, color: l === 'Late' && v ? 'var(--t-rose)' : undefined }}>{v}</b><div className="mute" style={{ fontSize: 11.5 }}>{l}</div></div>)}</div>
            {m.earned > 0 && <div className="mute" style={{ fontSize: 12.5, marginTop: 10 }}>Labour completed: <b className="num" style={{ color: 'var(--fg)' }}>{naira(m.earned)}</b></div>}
          </Card>))}</div>
      ))}
      {tab === 'tasks' && (!tasks ? <Loading /> : tasks.length === 0 ? <Empty icon="scissors" title="No tasks" text="Break an order into milestones and give each to someone." action={<Btn variant="gold" icon="plus" onClick={() => setTask({ title: '', milestone: 'Sewing', assignee: '', order_id: '', due_date: '', labor_cost_ngn: '' })}>Add task</Btn>} /> : (
        <Card>{[...open, ...done].map((t) => { const d = t.due_date ? daysFrom(t.due_date) : null; return (
          <div key={t.id} className="li" style={{ opacity: t.done ? 0.5 : 1 }}><button className={`sw ${t.done ? 'on' : ''}`} disabled={!canTick} onClick={() => toggle(t)} aria-label="Toggle done" style={{ width: 38, height: 24 }}><i style={{ width: 18, height: 18, top: 3, left: 3, transform: t.done ? 'translateX(14px)' : undefined }} /></button>
            <div className="t"><b style={{ textDecoration: t.done ? 'line-through' : undefined }}>{t.title || t.milestone}</b><span>{[t.milestone !== t.title && t.milestone, t.assignee, t.orders && orderNo(t.orders), t.orders?.profiles?.full_name].filter(Boolean).join(' · ')}</span></div>
            {t.labor_cost_ngn > 0 && <span className="mute num hide-m">{naira(t.labor_cost_ngn)}</span>}{d != null && !t.done && <Chip sm tone={d < 0 ? 't-rose' : d <= 2 ? 't-amber' : 't-mute'}>{d < 0 ? `${-d}d late` : d === 0 ? 'Today' : fmtDate(t.due_date, { day: 'numeric', month: 'short' })}</Chip>}</div>) })}</Card>
      ))}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit member' : 'Add team member'} foot={<>{edit?.id && <Btn variant="dng" onClick={delM} style={{ marginRight: 'auto' }}>Remove</Btn>}<Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="gold" disabled={!edit?.name?.trim()} onClick={saveM}>Save</Btn></>}>
        {edit && <div className="vs" style={{ '--g': '14px' }}><Field label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Select label="Role" value={edit.role || ''} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select><div className="fgrid c2"><Field label="Phone" value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /><Field label="Email" value={edit.email || ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></div>{edit.id && <Select label="Status" value={edit.active === false ? 'no' : 'yes'} onChange={(e) => setEdit({ ...edit, active: e.target.value === 'yes' })}><option value="yes">Active</option><option value="no">Inactive</option></Select>}<Msg>{edit.err}</Msg></div>}
      </Sheet>
      <Sheet open={!!task} onClose={() => setTask(null)} title="New task" foot={<><Btn variant="ghost" onClick={() => setTask(null)}>Cancel</Btn><Btn variant="gold" disabled={!task?.title?.trim()} onClick={saveT}>Add task</Btn></>}>
        {task && <div className="vs" style={{ '--g': '14px' }}><Field label="What needs doing?" value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} /><Select label="Milestone" value={task.milestone} onChange={(e) => setTask({ ...task, milestone: e.target.value })}>{['Cutting', 'Sewing', 'Embroidery', 'Fitting', 'Finishing', 'Pressing'].map((s) => <option key={s}>{s}</option>)}</Select><Select label="Assign to" value={task.assignee} onChange={(e) => setTask({ ...task, assignee: e.target.value })}><option value="">Unassigned</option>{(team || []).map((m) => <option key={m.id}>{m.name}</option>)}</Select><Select label="For order (optional)" value={task.order_id} onChange={(e) => setTask({ ...task, order_id: e.target.value })}><option value="">General</option>{orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).map((o) => <option key={o.id} value={o.id}>{orderNo(o)} · {o.profiles?.full_name}</option>)}</Select><div className="fgrid c2"><Field label="Due date" type="date" value={task.due_date} onChange={(e) => setTask({ ...task, due_date: e.target.value })} /><Field label="Labour cost" affix="₦" inputMode="decimal" value={task.labor_cost_ngn} onChange={(e) => setTask({ ...task, labor_cost_ngn: e.target.value.replace(/[^\d.]/g, '') })} /></div><Msg>{task.err}</Msg></div>}
      </Sheet>
    </Page>
  )
}
