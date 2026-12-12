import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import Stars from '../../components/Stars'
import { Area, Banner, Btn, Card, Chip, Empty, Loading, Msg, Page, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago } from '../../lib/format'

export default function Reviews() {
  const { can } = useAuth(), toast = useToast()
  const [list, setList] = useState(null), [tab, setTab] = useState('pending'), [err, setErr] = useState(''), [edit, setEdit] = useState(null), [busy, setBusy] = useState('')
  const load = () => api('/admin/reviews').then((d) => { setList(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const patch = async (r, body, ok) => { setBusy(r.id); try { await api(`/admin/reviews/${r.id}`, { method: 'PATCH', body }); if (ok) toast(ok); await load(); setEdit(null) } catch (e) { toast(e.message, { tone: 'rose' }) } setBusy('') }
  const remove = async (r) => { if (!confirm('Delete this review for good?')) return; try { await api(`/admin/reviews/${r.id}`, { method: 'DELETE' }); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const counts = (s) => (list || []).filter((r) => r.status === s).length
  const shown = (list || []).filter((r) => r.status === tab)
  const approved = (list || []).filter((r) => r.status === 'approved'), avg = approved.length ? (approved.reduce((s, r) => s + r.rating, 0) / approved.length).toFixed(1) : '—'
  return (
    <Page kicker="Customer feedback" title="Reviews" sub={approved.length ? `${avg} average from ${approved.length} published review${approved.length > 1 ? 's' : ''}. Approved reviews appear on your website.` : 'Approve reviews to show them on your website. Customers get a link from your Follow-ups after delivery.'}>
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load reviews.">{err}</Banner>}
      <TabBar id="rv" value={tab} onChange={setTab} items={[['pending', 'To approve', counts('pending') || ''], ['approved', 'Published', counts('approved') || ''], ['hidden', 'Hidden', counts('hidden') || '']]} />
      {!list ? <Loading rows={3} h={140} /> : shown.length === 0 ? <Empty icon="star" title={tab === 'pending' ? 'Nothing waiting' : 'Nothing here'} text="After an order is delivered, a review request shows up on your Follow-ups page." /> : (
        <div className="g2" style={{ alignItems: 'start' }}>{shown.map((r) => (
          <Card key={r.id}>
            <div className="hs"><Stars value={r.rating} size={18} /><span className="sp" />{r.featured && <Chip sm tone="t-gold" icon="star">Featured</Chip>}{!r.consent && <Chip sm tone="t-rose">Private</Chip>}</div>
            {edit?.id === r.id ? <div style={{ marginTop: 12 }}><Area label="Review text (the original is kept in the activity log)" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
              : <p style={{ margin: '12px 0', lineHeight: 1.6, whiteSpace: 'pre-wrap', color: r.body ? undefined : 'var(--fg3)' }}>{r.body ? `“${r.body}”` : 'Rating only, no comment.'}</p>}
            <div className="mute" style={{ fontSize: 13 }}><b style={{ color: 'var(--fg)' }}>{r.display_name || r.client}</b> · {r.order_code}{r.piece ? ` · ${r.piece}` : ''} · {ago(r.created_at)}</div>
            {!r.consent && <p className="mute" style={{ fontSize: 12.5, marginTop: 8 }}>This customer asked to keep their review private, so it can’t be published.</p>}
            {r.reply && edit?.id !== r.id && <div className="card flat" style={{ padding: '10px 14px', marginTop: 12, fontSize: 14 }}><b style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--gold-active)' }}>Your reply</b><br />{r.reply}</div>}
            {edit?.id === r.id && <div style={{ marginTop: 10 }}><Area label="Public reply (optional)" value={edit.reply} onChange={(e) => setEdit({ ...edit, reply: e.target.value })} /></div>}
            <div className="hs wrapx" style={{ marginTop: 14, '--g': '8px' }}>
              {edit?.id === r.id ? <><Btn size="sm" variant="gold" busy={busy === r.id} onClick={() => patch(r, { body: edit.body, reply: edit.reply }, 'Saved')}>Save</Btn><Btn size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn></> : <>
                {r.status !== 'approved' && <Btn size="sm" variant="gold" icon="check" busy={busy === r.id} disabled={!r.consent} onClick={() => patch(r, { status: 'approved' }, 'Published on your website')}>Approve</Btn>}
                {r.status === 'approved' && <Btn size="sm" variant="soft" icon="star" onClick={() => patch(r, { featured: !r.featured }, r.featured ? 'Unfeatured' : 'Featured at the top')}>{r.featured ? 'Unfeature' : 'Feature'}</Btn>}
                {r.status !== 'hidden' && <Btn size="sm" variant="ghost" onClick={() => patch(r, { status: 'hidden' }, 'Hidden')}>Hide</Btn>}
                <Btn size="sm" variant="ghost" icon="edit" onClick={() => setEdit({ id: r.id, body: r.body || '', reply: r.reply || '' })}>Edit / reply</Btn>
                {can('orders.delete') && <Btn size="sm" variant="ghost" icon="trash" onClick={() => remove(r)} aria-label="Delete" />}</>}
            </div>
          </Card>))}</div>
      )}
    </Page>
  )
}
