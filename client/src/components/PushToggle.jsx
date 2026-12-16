import { useEffect, useState } from 'react'
import { Btn, Msg, Switch } from './ui/kit'
import { api } from '../lib/api'
import { currentSubscription, disablePush, enablePush, isIOS, isStandalone, pushSupported } from '../lib/pwa'

// Turn notifications on or off for THIS phone or computer.
export default function PushToggle({ audience = 'client' }) {
  const [state, setState] = useState('loading'), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const check = async () => {
    try {
      const k = await api('/push/key')
      if (!k.enabled) return setState('off-server')
      if (!pushSupported()) return setState(isIOS() && !isStandalone() ? 'ios-install' : 'unsupported')
      if (Notification.permission === 'denied') return setState('blocked')
      setState((await currentSubscription()) ? 'on' : 'off')
    } catch { setState('unsupported') }
  }
  useEffect(() => { check() }, [])
  const toggle = async () => {
    if (busy) return
    setBusy(true); setErr(''); setNote('')
    try { if (state === 'on') await disablePush(api); else await enablePush(api); await check() } catch (e) { setErr(e.message); if (e.denied) setState('blocked') }
    setBusy(false)
  }
  const test = async () => { setNote(''); try { const r = await api('/me/push/test', { method: 'POST' }); setNote(r.sent ? 'Sent. It should appear in a moment.' : 'Nothing was sent. Try turning it off and on again.') } catch (e) { setErr(e.message) } }
  const what = audience === 'staff' ? 'new quote requests, signed agreements, payments and measurements' : 'updates about your orders, fittings and quotes'
  if (state === 'loading' || state === 'off-server') return null
  if (state === 'ios-install') return <div className="opt"><span className="sp"><b>Notifications</b><span>On iPhone and iPad, first add this app to your Home Screen (Share → Add to Home Screen), open it from there, then turn notifications on.</span></span></div>
  if (state === 'unsupported') return <div className="opt"><span className="sp"><b>Notifications</b><span>This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari (installed to the Home Screen).</span></span></div>
  if (state === 'blocked') return <div className="opt"><span className="sp"><b>Notifications are blocked</b><span>Allow notifications for this site in your browser or phone settings, then come back and turn them on.</span></span></div>
  return (
    <div className="vs" style={{ '--g': '8px' }}>
      <div className="opt"><span className="sp"><b>Notifications on this device</b><span>Get {what} as they happen.</span></span><Switch on={state === 'on'} onChange={toggle} label="Notifications on this device" disabled={busy} /></div>
      {state === 'on' && <div className="hs" style={{ '--g': '10px' }}><Btn size="sm" variant="ghost" onClick={test}>Send a test</Btn><span className="mute" style={{ fontSize: 13 }}>{note}</span></div>}
      <Msg>{err}</Msg>
    </div>
  )
}
