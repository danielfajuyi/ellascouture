import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { Page, Badge, Fld } from '../../components/admin/Ui'

const SMS_PRESETS = {
  'Fitting reminder': 'Hello [name], a reminder of your fitting at Ella’s Couture on [date] at [time].',
  'Order update': 'Hello [name], your order has moved to the next stage. Log in to your dashboard to see the details.',
  'Ready for collection': 'Hello [name], your outfit is ready. Please contact us to arrange collection or delivery.',
}

export default function Messages() {
  const [clients, setClients] = useState([]); const [log, setLog] = useState([])
  const [channel, setChannel] = useState('sms'); const [to, setTo] = useState(''); const [body, setBody] = useState('')
  const [template, setTemplate] = useState(''); const [params, setParams] = useState('')
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const loadLog = () => api('/admin/messages').then(setLog).catch(() => {})
  useEffect(() => { api('/admin/clients').then(setClients).catch(() => {}); loadLog() }, [])

  async function send() {
    setBusy(true); setErr(''); setMsg('')
    try {
      await api('/admin/messages', { method: 'POST', body: { channel, to, body, template, params: params.split(',').map((s) => s.trim()).filter(Boolean) } })
      setMsg('Message sent.')
    } catch (e) { setErr(e.message) }
    setBusy(false); loadLog()
  }

  return (
    <Page kicker="WhatsApp / SMS dispatcher" title="Messages">
      <div className="split" style={{ gap: 48 }}>
        <div style={{ display: 'grid', gap: 22 }}>
          <div className="row" style={{ gap: 10 }}>{[['sms', 'SMS'], ['whatsapp', 'WhatsApp']].map(([k, t]) => <button key={k} className={`pill ${channel === k ? 'on' : ''}`} onClick={() => setChannel(k)}>{t}</button>)}</div>
          <Fld label="Client"><select onChange={(e) => setTo(e.target.value)} defaultValue=""><option value="">Pick a client with a phone number…</option>{clients.filter((c) => c.phone).map((c) => <option key={c.id} value={c.phone}>{c.full_name || 'Client'} · {c.phone}</option>)}</select></Fld>
          <Fld label="Phone number"><input value={to} onChange={(e) => setTo(e.target.value)} placeholder="0801 234 5678 or 234801…" /></Fld>
          {channel === 'sms' ? (
            <>
              <div className="row" style={{ gap: 8 }}>{Object.entries(SMS_PRESETS).map(([k, v]) => <button key={k} className="pill" onClick={() => setBody(v)}>{k}</button>)}</div>
              <Fld label="Message"><textarea value={body} onChange={(e) => setBody(e.target.value)} /></Fld>
            </>
          ) : (
            <>
              <Fld label="Approved template name"><input value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="e.g. fitting_reminder" /></Fld>
              <Fld label="Template values, in order (comma separated)"><input value={params} onChange={(e) => setParams(e.target.value)} placeholder="Ada, Friday 14 March, 2pm" /></Fld>
              <p className="muted" style={{ fontSize: 13 }}>WhatsApp only lets a business start a chat with a template that Meta has approved. Create templates in your WhatsApp Business account first.</p>
            </>
          )}
          {err && <p className="err">{err}</p>}{msg && <p style={{ color: '#8fc9a0' }}>{msg}</p>}
          <div><button className="btn solid" disabled={busy || !to} onClick={send}>{busy ? 'Sending…' : `Send ${channel === 'sms' ? 'SMS' : 'WhatsApp'}`}</button></div>
        </div>
        <div>
          <p className="kicker" style={{ marginBottom: 16 }}>Recent messages</p>
          {log.map((m) => <div className="kv" key={m.id} style={{ alignItems: 'flex-start' }}><span>{m.channel} · {m.to_addr}<br /><small className="muted">{m.error || m.body?.slice(0, 80)}</small></span><Badge s={m.status} /></div>)}
          {log.length === 0 && <p className="muted">Nothing sent yet.</p>}
        </div>
      </div>
    </Page>
  )
}
