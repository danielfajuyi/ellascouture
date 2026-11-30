import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, Btn, Chip, Empty, FChips, Loading, Msg, Page, SearchBox, Seg, useDebounced } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { ago, downloadCsv } from '../../lib/format'

const ENTITY = [['all', 'Everything'], ['orders', 'Orders'], ['clients', 'Customers'], ['transactions', 'Money'], ['staff', 'Staff'], ['settings', 'Settings'], ['materials', 'Inventory'], ['bookings', 'Appointments']]
const ROLE = { owner: 'Owner', frontdesk: 'Front desk', tailor: 'Tailor', client: 'Customer', system: 'System' }
const when = (t) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const show = (v) => (v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

function Diff({ before, after }) {
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
  if (!keys.length) return <p className="mute">No field details were recorded.</p>
  return (
    <div className="scrollx"><table className="tbl2" style={{ minWidth: 420 }}><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>
      {keys.map((k) => { const b = before?.[k], a = after?.[k], changed = before && k in before && JSON.stringify(b) !== JSON.stringify(a); return (
        <tr key={k}><td style={{ fontWeight: 700 }}>{k}</td><td style={{ color: changed ? 'var(--t-rose)' : 'var(--fg3)', textDecoration: changed ? 'line-through' : 'none', wordBreak: 'break-word' }}>{before ? show(b) : '—'}</td><td style={{ color: changed ? 'var(--t-sage)' : undefined, wordBreak: 'break-word' }}>{show(a)}</td></tr>) })}
    </tbody></table></div>
  )
}

export default function AuditLog() {
  const [rows, setRows] = useState([]), [next, setNext] = useState(null), [loading, setLoading] = useState(true), [err, setErr] = useState('')
  const [entity, setEntity] = useState('all'), [kind, setKind] = useState('changes'), [q, setQ] = useState(''), [open, setOpen] = useState(null)
  const dq = useDebounced(q, 300), seq = useRef(0)
  const params = (before) => { const p = new URLSearchParams({ limit: '50' }); if (entity !== 'all') p.set('entity', entity); if (dq) p.set('q', dq); if (kind === 'signins') p.set('action', 'auth.'); if (kind === 'problems') p.set('ok', 'false'); if (before) p.set('before', before); return p.toString() }
  const load = async (before = null) => {
    const my = ++seq.current; setLoading(true)
    try { const r = await api(`/admin/audit?${params(before)}`); if (my !== seq.current) return; setRows((x) => (before ? [...x, ...r.rows] : r.rows)); setNext(r.next); setErr('') } catch (e) { if (my === seq.current) setErr(e.message) }
    if (my === seq.current) setLoading(false)
  }
  useEffect(() => { load() }, [entity, dq, kind])
  const list = kind === 'changes' ? rows.filter((r) => !r.action.startsWith('auth.')) : rows

  return (
    <Page kicker="Who changed what" title="Activity log" sub="Every change made in the studio is recorded here and cannot be edited or deleted."
      actions={<Btn variant="ghost" icon="download" onClick={() => downloadCsv('activity-log.csv', [['When', 'Who', 'Role', 'What', 'Where', 'IP', 'OK'], ...list.map((r) => [r.at, r.actor_name, r.actor_role, r.summary, r.action, r.ip, r.ok])])}>Export</Btn>}>
      <div className="hs wrapx" style={{ marginBottom: 12, '--g': '12px' }}>
        <div className="sp" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search people or what happened" /></div>
        <Seg id="ak" value={kind} onChange={setKind} items={[['changes', 'Changes'], ['signins', 'Sign-ins'], ['problems', 'Blocked / failed']]} />
      </div>
      {kind === 'changes' && <FChips value={entity} onChange={setEntity} items={ENTITY} />}
      <div style={{ height: 14 }} />
      {err && <Msg>{err}</Msg>}
      {loading && !rows.length ? <Loading rows={5} h={64} /> : list.length === 0 ? <Empty icon="receipt" title="Nothing here yet" text="Changes will appear as soon as your team starts working." /> : (
        <div className="card" style={{ padding: '6px 20px' }}>
          {list.map((r) => (
            <div key={r.id} className="li click" onClick={() => setOpen(r)} style={{ alignItems: 'flex-start' }}>
              <Avatar name={r.actor_name || '?'} size="sm" tone={r.ok ? undefined : 'rose'} />
              <div className="t"><b style={{ fontWeight: 600 }}>{r.summary || r.action}</b>
                <span>{r.actor_name || 'Unknown'}{r.actor_role ? ` · ${ROLE[r.actor_role] || r.actor_role}` : ''} · {ago(r.at)}</span></div>
              {!r.ok && <Chip sm tone="t-rose">Blocked</Chip>}
              <Icon n="chev-r" size={16} />
            </div>
          ))}
          {next && <div className="tc" style={{ padding: 14 }}><Btn variant="soft" busy={loading} onClick={() => load(next)}>Load older</Btn></div>}
        </div>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.summary || 'Activity'} sub={open ? when(open.at) : ''}>
        {open && <div className="vs" style={{ '--g': '18px' }}>
          <div>
            <div className="kv2"><span>Who</span><span>{open.actor_name || 'Unknown'}{open.actor_role ? ` (${ROLE[open.actor_role] || open.actor_role})` : ''}</span></div>
            <div className="kv2"><span>When</span><span>{new Date(open.at).toLocaleString()}</span></div>
            <div className="kv2"><span>Action</span><span style={{ fontFamily: 'monospace', fontSize: 13 }}>{open.action}</span></div>
            {open.entity_id && <div className="kv2"><span>Record</span><span style={{ fontFamily: 'monospace', fontSize: 12.5 }}>{open.entity} · {open.entity_id}</span></div>}
            {open.ip && <div className="kv2"><span>IP address</span><span>{open.ip}</span></div>}
            <div className="kv2"><span>Result</span><span>{open.ok ? <Chip sm tone="t-sage">Done</Chip> : <Chip sm tone="t-rose">Blocked or failed</Chip>}</span></div>
          </div>
          {(open.before || open.after) && <div><div className="card-t" style={{ marginBottom: 8 }}>What changed</div><Diff before={open.before} after={open.after} /></div>}
          <Btn variant="soft" icon="copy" onClick={() => navigator.clipboard?.writeText(JSON.stringify(open, null, 2))} style={{ width: 'fit-content' }}>Copy details</Btn>
        </div>}
      </Sheet>
    </Page>
  )
}
