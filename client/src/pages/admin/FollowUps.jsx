import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Menu } from '../../components/ui/Sheet'
import { Avatar, Banner, Btn, Chip, Empty, FChips, Loading, Page, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, naira, smsLink, waLink } from '../../lib/format'

const KIND = {
  balance: ['Payments', 'wallet'], ready: ['Ready to collect', 'bag'], delivery: ['Deliveries', 'clock'], fitting: ['Fittings', 'calendar'],
  reschedule: ['Moved fittings', 'swap'], birthday: ['Birthdays', 'cake'], quote: ['Quotes', 'receipt'], payment: ['Unfinished payments', 'card'], delivered: ['Review requests', 'star'],
  quote_draft: ['Unfinished quote requests', 'edit'], approval: ['Waiting for approval', 'check'], event: ['Event dates at risk', 'flame'], measure: ['Measurements not entered', 'ruler'],
}
const WHEN = { 1: ['Do today', 'rose'], 2: ['Soon', 'amber'], 3: ['When you can', 'sky'] }

function Card({ it, pending, onOpen, onMark, onCancelPending, onSnooze, onUndo }) {
  const [edit, setEdit] = useState(false), [msg, setMsg] = useState(it.message)
  useEffect(() => setMsg(it.message), [it.message])
  const [Lbl, ic] = KIND[it.kind] || [it.kind, 'sparkle'], [when, tone] = WHEN[it.priority] || WHEN[3]
  const live = it.state === 'todo'
  return (
    <article className="card pad" style={{ display: 'grid', gap: 14, opacity: it.state === 'done' ? 0.8 : 1 }}>
      <div className="hs" style={{ alignItems: 'flex-start' }}>
        <Avatar name={it.client.name} />
        <div className="t sp" style={{ minWidth: 0 }}>
          <b style={{ fontSize: 15.5, display: 'block' }}>{it.title}</b>
          <span className="mute" style={{ fontSize: 13.5 }}>{it.detail}</span>
        </div>
        <div className="vs" style={{ '--g': '6px', justifyItems: 'end' }}>
          <Chip sm tone={`t-${it.tone}`} icon={ic}>{Lbl}</Chip>
          {live && <Chip sm tone={`t-${tone}`} dot>{when}</Chip>}
        </div>
      </div>

      {edit ? <textarea className="card flat" value={msg} onChange={(e) => setMsg(e.target.value)} rows={4} style={{ width: '100%', padding: 14, borderRadius: 16, resize: 'vertical', color: 'var(--fg)', border: '1px solid var(--gold)', background: 'var(--card2)' }} autoFocus aria-label="Message" />
        : <div className="card flat" style={{ padding: '12px 14px', borderRadius: 16, fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{msg}</div>}

      {it.state === 'done' && it.last && <div className="hs wrapx" style={{ fontSize: 13, '--g': '8px' }}><Chip sm tone="t-sage" icon="check">Sent {ago(it.last.at)}</Chip><span className="mute">{it.last.channel}{it.last.by ? ` · ${it.last.by}` : ''}</span><span className="sp" /><Btn size="sm" variant="ghost" icon="undo" onClick={() => onUndo(it)}>Undo</Btn></div>}
      {it.state === 'snoozed' && <div className="hs wrapx" style={{ fontSize: 13 }}><Chip sm tone="t-mute" icon="clock">Snoozed until {new Date(it.snoozed_until).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Chip></div>}

      {live && (pending ? (
        <div className="banner" style={{ '--c': 'var(--t-sage)', margin: 0, padding: '12px 14px' }}>
          <Icon n="check" /><div className="sp"><b>Did you send it?</b> <span>Mark it so it leaves your list.</span></div>
          <Btn size="sm" variant="gold" onClick={() => onMark(it, pending, msg)}>Yes, sent</Btn><Btn size="sm" variant="ghost" onClick={onCancelPending}>Not yet</Btn>
        </div>
      ) : (
        <div className="hs wrapx" style={{ '--g': '8px' }}>
          {it.no_phone ? <Link className="bt sm" to={it.client.id ? `/admin/customers/${it.client.id}` : '/admin/customers'}><Icon n="phone" />Add a phone number</Link> : <>
            <button className="bt sm" style={{ background: '#25D366', color: '#06210f', borderColor: 'transparent' }} onClick={() => { window.open(waLink(it.client.phone, msg), '_blank'); onOpen(it, 'whatsapp') }}><Icon n="whatsapp" />WhatsApp</button>
            <button className="bt sm" onClick={() => { onOpen(it, 'sms'); window.location.href = smsLink(it.client.phone, msg) }}><Icon n="msg" />SMS</button>
            <a className="bt sm" href={`tel:${it.client.phone}`} onClick={() => onOpen(it, 'call')}><Icon n="phone" />Call</a></>}
          <Btn size="sm" variant="ghost" icon="edit" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit text'}</Btn>
          <span className="sp" />
          <Menu align="right" trigger={<Btn size="sm" variant="ghost" icon="clock">Later</Btn>} items={[{ label: 'Tomorrow', onClick: () => onSnooze(it, 1) }, { label: 'In 3 days', onClick: () => onSnooze(it, 3) }, { label: 'Next week', onClick: () => onSnooze(it, 7) }, { label: 'Hide for a month', onClick: () => onSnooze(it, 30) }]} />
        </div>
      ))}
    </article>
  )
}

export default function FollowUps() {
  const { can } = useAuth(), toast = useToast()
  const [data, setData] = useState(null), [err, setErr] = useState(''), [tab, setTab] = useState('todo'), [kind, setKind] = useState('all'), [pending, setPending] = useState({})
  const load = () => api('/admin/followups').then((d) => { setData(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => { const f = () => document.visibilityState === 'visible' && load(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])

  const items = data?.items || []
  const inTab = useMemo(() => items.filter((i) => i.state === tab), [items, tab])
  const kinds = useMemo(() => Object.entries(inTab.reduce((a, i) => ({ ...a, [i.kind]: (a[i.kind] || 0) + 1 }), {})), [inTab])
  const shown = inTab.filter((i) => kind === 'all' || i.kind === kind)
  useEffect(() => { if (kind !== 'all' && !kinds.some(([k]) => k === kind)) setKind('all') }, [kinds])

  const patchItem = (id, p) => setData((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }))
  const mark = async (it, channel, message) => {
    try {
      const row = await api('/admin/followups/log', { method: 'POST', body: { kind: it.kind, ref: it.ref, channel, message, client_id: it.client.id, order_id: it.order?.id } })
      setPending((p) => { const { [it.id]: _, ...rest } = p; return rest })
      patchItem(it.id, { state: 'done', last: { at: row.created_at, channel, by: row.sent_by_name, log_id: row.id } })
      toast(`Marked as sent to ${it.client.name.split(' ')[0]}`, { action: { label: 'Undo', run: () => undo({ ...it, last: { log_id: row.id } }) } })
    } catch (e) { toast(e.message, { tone: 'rose' }) }
  }
  const undo = async (it) => { try { await api(`/admin/followups/log/${it.last.log_id}`, { method: 'DELETE' }); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const snooze = async (it, days) => { try { await api('/admin/followups/snooze', { method: 'POST', body: { kind: it.kind, ref: it.ref, days, client_id: it.client.id, order_id: it.order?.id } }); toast(`Hidden for ${days === 1 ? 'a day' : days + ' days'}`); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }

  return (
    <Page kicker="Messages you send yourself" title="Follow-ups" sub={data ? (data.counts.todo ? `${data.counts.todo} to send today. Tap WhatsApp or SMS, send, then mark it done.` : 'Nothing waiting. You are all caught up.') : ' '}
      actions={can('settings') && <Btn variant="ghost" icon="edit" as={Link} to="/admin/settings?tab=messages">Edit message templates</Btn>}>
      {err && <Banner tone="rose" icon="alert" title="Couldn’t load follow-ups.">{err}</Banner>}
      {!data && !err ? <Loading rows={3} h={170} /> : data && (
        <>
          <TabBar id="fu" value={tab} onChange={setTab} items={[['todo', 'To send', data.counts.todo || ''], ['snoozed', 'Later', data.counts.snoozed || ''], ['done', 'Sent', data.counts.done || '']]} />
          {kinds.length > 1 && <><FChips value={kind} onChange={setKind} items={[['all', 'Everything', inTab.length], ...kinds.map(([k, n]) => [k, KIND[k]?.[0] || k, n])]} /><div style={{ height: 14 }} /></>}
          {shown.length === 0 ? (
            tab === 'todo' ? <Empty icon="sparkle" title="You’re all caught up" text="Payment reminders, deliveries, fittings and birthdays appear here when it’s time." />
              : <Empty icon={tab === 'done' ? 'check' : 'clock'} title={tab === 'done' ? 'Nothing sent yet' : 'Nothing snoozed'} text={tab === 'done' ? 'Messages you mark as sent show here for a few days.' : 'Anything you postpone waits here.'} />
          ) : <div className="g2" style={{ alignItems: 'start' }}>{shown.map((it) => <Card key={it.id} it={it} pending={pending[it.id]} onOpen={(i, ch) => setPending((p) => ({ ...p, [i.id]: ch }))} onCancelPending={() => setPending((p) => { const { [it.id]: _, ...rest } = p; return rest })} onMark={mark} onSnooze={snooze} onUndo={undo} />)}</div>}
          <p className="mute tc" style={{ fontSize: 12.5, marginTop: 26 }}>Messages open in your own WhatsApp or messaging app, so they come from your number and cost nothing.</p>
        </>
      )}
    </Page>
  )
}
