import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Btn, Card, Empty, Loading, Page } from '../../components/ui/kit'
import { api } from '../../lib/api'
import { ago } from '../../lib/format'
import { useClient } from './ClientLayout'

const IC = { stage: ['sparkle', 'sky'], payment: ['check', 'sage'], quote: ['receipt', 'amber'], media: ['image', 'plum'], order: ['orders', 'gold'] }
export default function Updates() {
  const { reload } = useClient(), nav = useNavigate(), [list, setList] = useState(null)
  const load = () => api('/notifications').then(setList).catch(() => setList([]))
  useEffect(() => { load() }, [])
  const readAll = async () => { await api('/notifications/read', { method: 'POST', body: {} }); load(); reload() }
  const open = async (n) => { if (!n.read) { await api('/notifications/read', { method: 'POST', body: { ids: [n.id] } }).catch(() => {}); reload() } if (n.link) nav(n.link) }
  if (!list) return <Page><Loading /></Page>
  return (
    <Page kicker="What’s new" title="Updates" actions={list.some((n) => !n.read) && <Btn variant="soft" icon="check" onClick={readAll}>Mark all read</Btn>}>
      {list.length === 0 ? <Empty icon="bell" title="You’re all caught up" text="Order progress, quotes and fitting photos will show up here." /> : <Card>{list.map((n) => { const [ic, t] = IC[n.kind] || ['bell', 'gold']; return (
        <div key={n.id} className="li click" onClick={() => open(n)}><span className="av" style={{ '--c': `var(--t-${t})` }}><Icon n={ic} size={18} /></span><div className="t"><b>{n.title}</b><span>{n.body}</span></div><div className="tr" style={{ fontSize: 12 }}><span className="mute">{ago(n.created_at)}</span>{!n.read && <div><i className="notice-dot" /></div>}</div></div>) })}</Card>}
    </Page>
  )
}
