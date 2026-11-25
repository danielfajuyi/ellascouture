import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Area, Avatar, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, Seg, Select, TabBar } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, fmtDate, naira, waLink } from '../../lib/format'

export default function Inbox() {
  const toast = useToast(), [tab, setTab] = useState('enquiries'), [msgs, setMsgs] = useState(null), [gifts, setGifts] = useState(null), [log, setLog] = useState(null), [err, setErr] = useState('')
  const [m, setM] = useState({ channel: 'sms', to: '', body: '', template: '', p: '' }), [busy, setBusy] = useState(false), [sent, setSent] = useState('')
  const load = () => { api('/admin/contact-messages').then(setMsgs).catch((e) => setErr(e.message)); api('/admin/gift-cards').then(setGifts).catch(() => setGifts([])); api('/admin/messages').then(setLog).catch(() => setLog([])) }
  useEffect(() => { load() }, [])
  const gift = async (g, a) => { try { await api(`/admin/gift-cards/${g.id}/${a}`, { method: 'POST' }); toast(a === 'activate' ? 'Gift card activated' : 'Voided'); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }
  const send = async () => { setBusy(true); setSent(''); try { await api('/admin/messages', { method: 'POST', body: { channel: m.channel, to: m.to, body: m.body, template: m.template, params: m.p.split(',').map((x) => x.trim()).filter(Boolean) } }); toast('Message sent'); setSent('ok'); load() } catch (e) { setSent(e.message) } setBusy(false) }
  const pend = (gifts || []).filter((g) => g.status === 'pending').length
  return (
    <Page kicker="Everything that arrives" title="Inbox" sub="Website enquiries, gift cards and messages to your customers.">
      {err && <Msg>{err}</Msg>}
      <TabBar id="ib" value={tab} onChange={setTab} items={[['enquiries', 'Enquiries', msgs?.length || ''], ['gifts', 'Gift cards', pend || ''], ['send', 'Send a message']]} />
      {tab === 'enquiries' && (!msgs ? <Loading /> : msgs.length === 0 ? <Empty icon="inbox" title="No enquiries yet" text="Messages from your contact form land here." /> : (
        <div className="vs">{msgs.map((x) => (
          <Card key={x.id}><div className="hs" style={{ alignItems: 'flex-start' }}><Avatar name={x.name} /><div className="sp"><b>{x.name}</b><div className="mute" style={{ fontSize: 13 }}>{[x.email, x.phone].filter(Boolean).join(' · ')} · {ago(x.created_at)}</div><p style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{x.message}</p></div>
            <div className="vs" style={{ '--g': '6px' }}>{x.phone && <a className="bt sm" href={waLink(x.phone, `Hello ${x.name?.split(' ')[0]}, thank you for contacting Ella’s Couture. `)} target="_blank" rel="noreferrer"><Icon n="whatsapp" />Reply</a>}{x.email && <a className="bt sm" href={`mailto:${x.email}`}><Icon n="mail" />Email</a>}</div></div></Card>))}</div>
      ))}
      {tab === 'gifts' && (!gifts ? <Loading /> : gifts.length === 0 ? <Empty icon="gift" title="No gift cards" /> : (
        <Card pad={false}><div className="scrollx" style={{ padding: '18px 0' }}><table className="tbl2"><thead><tr><th>Code</th><th>For</th><th className="r">Value</th><th className="r">Balance</th><th>Status</th><th /></tr></thead><tbody>{gifts.map((g) => (
          <tr key={g.id}><td><b>{g.code}</b></td><td>{g.recipient_name || '—'}<div className="mute" style={{ fontSize: 12 }}>{fmtDate(String(g.created_at).slice(0, 10))}</div></td><td className="r num">{naira(g.amount_ngn)}</td><td className="r num">{naira(g.balance_ngn)}</td><td><Chip sm tone={g.status === 'active' ? 't-sage' : g.status === 'pending' ? 't-amber' : 't-mute'}>{g.status}</Chip></td><td className="r">{g.status === 'pending' && <Btn size="sm" variant="soft" onClick={() => gift(g, 'activate')}>Activate</Btn>} {g.status !== 'void' && <Btn size="sm" variant="ghost" onClick={() => gift(g, 'void')}>Void</Btn>}</td></tr>))}</tbody></table></div></Card>
      ))}
      {tab === 'send' && (
        <div className="g-main"><Card title="New message" big><div className="vs" style={{ '--g': '14px' }}>
          <Seg id="ch" value={m.channel} onChange={(channel) => setM({ ...m, channel })} items={[['sms', 'SMS', 'msg'], ['whatsapp', 'WhatsApp template', 'whatsapp']]} />
          <Field label="Phone number" inputMode="tel" value={m.to} onChange={(e) => setM({ ...m, to: e.target.value })} />
          {m.channel === 'sms' ? <Area label="Message" value={m.body} onChange={(e) => setM({ ...m, body: e.target.value })} /> : <><Field label="Approved template name" value={m.template} onChange={(e) => setM({ ...m, template: e.target.value })} /><Field label="Template values (comma separated)" value={m.p} onChange={(e) => setM({ ...m, p: e.target.value })} /></>}
          {sent && <Msg tone={sent === 'ok' ? 'sage' : 'rose'}>{sent === 'ok' ? 'Sent.' : sent}</Msg>}
          <Btn variant="gold" busy={busy} disabled={!m.to || (m.channel === 'sms' ? !m.body.trim() : !m.template.trim())} onClick={send} icon="arrow-r">Send</Btn></div></Card>
          <Card title="Recent messages" big>{!log ? <Loading rows={2} /> : log.length === 0 ? <p className="mute">Nothing sent yet.</p> : log.slice(0, 12).map((l) => <div key={l.id} className="li"><span className="av sm" style={{ '--c': l.status === 'sent' ? 'var(--t-sage)' : 'var(--t-rose)' }}><Icon n={l.channel === 'sms' ? 'msg' : 'whatsapp'} size={14} /></span><div className="t"><b>{l.to_addr}</b><span className="ellip">{l.body}</span></div><span className="mute" style={{ fontSize: 12 }}>{ago(l.created_at)}</span></div>)}</Card></div>
      )}
    </Page>
  )
}
