import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Avatar, Banner, Btn, Chip, Empty, FChips, Loading, Page, SearchBox, Stat } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { downloadCsv, naira } from '../../lib/format'
import NewCustomer from './NewCustomer'

const monthNow = new Date().getMonth()
const FILTERS = {
  all: ['Everyone', () => true],
  active: ['Active orders', (c) => c.active > 0],
  balance: ['Owes balance', (c) => c.balance > 0],
  vip: ['VIP', (c) => c.tags?.includes('VIP')],
  bridal: ['Bridal', (c) => c.tags?.includes('Bridal')],
  bday: ['Birthday this month', (c) => c.birthday && new Date(`${c.birthday}T12:00`).getMonth() === monthNow],
  walkin: ['Walk-ins', (c) => c.walk_in],
}

export default function Customers() {
  const toast = useToast(), nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [list, setList] = useState(null), [q, setQ] = useState(''), [f, setF] = useState('all'), [err, setErr] = useState('')
  const load = () => api('/admin/clients').then((d) => setList(d.filter((c) => c.role !== 'admin'))).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const canImport = typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window
  const shown = useMemo(() => (list || []).filter(FILTERS[f][1]).filter((c) => !q || `${c.full_name} ${c.phone} ${c.email}`.toLowerCase().includes(q.toLowerCase())), [list, f, q])
  const counts = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([k, [, fn]]) => [k, (list || []).filter(fn).length])), [list])

  async function importContacts() {
    try {
      const picked = await navigator.contacts.select(['name', 'tel'], { multiple: true })
      let n = 0
      for (const p of picked) { const name = p.name?.[0]; if (!name) continue; try { await api('/admin/clients', { method: 'POST', body: { full_name: name, phone: p.tel?.[0] || '' } }); n++ } catch { /* skip duplicates */ } }
      toast(`${n} contact${n === 1 ? '' : 's'} imported`); load()
    } catch { /* cancelled */ }
  }

  return (
    <Page kicker="Your clientele" title="Customers" sub={list ? `${list.length} customer${list.length === 1 ? '' : 's'} · ${naira(list.reduce((s, c) => s + c.balance, 0))} owed` : ' '}
      actions={<><Btn variant="ghost" icon="download" className="hide-m" onClick={() => downloadCsv('customers.csv', [['Name', 'Phone', 'Email', 'Orders', 'Spent', 'Balance'], ...shown.map((c) => [c.full_name, c.phone, c.email, c.orders_count, c.spent, c.balance])])}>Export</Btn><Btn variant="gold" icon="plus" onClick={() => setSp({ new: '1' }, { replace: true })}>New customer</Btn></>}>
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load customers.">{err}</Banner>}
      <div className="hs wrapx" style={{ marginBottom: 12 }}><div className="sp" style={{ minWidth: 240 }}><SearchBox value={q} onChange={setQ} placeholder="Search by name, phone or email" /></div></div>
      <FChips value={f} onChange={setF} items={Object.entries(FILTERS).map(([k, [l]]) => [k, l, counts[k]])} />
      <div style={{ height: 14 }} />
      {canImport && <div className="card flat" style={{ padding: 14, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14 }}><span className="opt" style={{ border: 0, padding: 0, flex: 1 }}><span className="ic"><Icon n="users" /></span><span><b>Import from your phone</b><span>Add many customers from your contact list at once</span></span></span><Btn variant="soft" size="sm" onClick={importContacts}>Choose contacts</Btn></div>}
      {!list ? <Loading rows={4} h={92} /> : shown.length === 0 ? (
        <Empty icon="users" title={q || f !== 'all' ? 'No customers match' : 'No customers yet'} text="Add a customer to save their measurements, orders and payments in one place." action={<Btn variant="gold" icon="plus" onClick={() => setSp({ new: '1' }, { replace: true })}>Add customer</Btn>} />
      ) : (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>
          {shown.map((c) => (
            <Link key={c.id} to={`/admin/customers/${c.id}`} className="card hover pad" style={{ display: 'grid', gap: 12 }}>
              <div className="hs"><Avatar name={c.full_name} size="lg" /><div className="t sp" style={{ minWidth: 0 }}><b className="ellip" style={{ fontSize: 16, display: 'block' }}>{c.full_name || 'Unnamed'}</b><span className="mute ellip" style={{ display: 'block', fontSize: 13 }}>{c.phone || c.email || 'No contact details'}</span></div><Icon n="chev-r" size={18} /></div>
              <div className="hs wrapx" style={{ '--g': '6px' }}>{c.tags?.map((t) => <Chip key={t} sm tone="t-plum">{t}</Chip>)}{c.walk_in && <Chip sm tone="t-mute">Walk-in</Chip>}{c.active > 0 && <Chip sm tone="t-sky" dot>{c.active} active</Chip>}{c.balance > 0 && <Chip sm tone="t-rose">{naira(c.balance)} due</Chip>}</div>
              <div className="hs mute" style={{ fontSize: 12.5, justifyContent: 'space-between' }}><span>{c.orders_count} order{c.orders_count === 1 ? '' : 's'}</span><span>Spent <b className="num" style={{ color: 'var(--fg)' }}>{naira(c.spent)}</b></span></div>
            </Link>
          ))}
        </div>
      )}
      <NewCustomer open={sp.get('new') === '1'} onClose={() => setSp({}, { replace: true })} onCreated={(c) => nav(`/admin/customers/${c.id}`)} />
    </Page>
  )
}
