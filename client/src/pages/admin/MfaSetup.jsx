import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon'
import QrCode from '../../components/ui/QrCode'
import { Banner, Btn, Card, Chip, Field, Loading, Msg, Switch } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { fmtDate } from '../../lib/format'

const group = (s) => String(s).replace(/(.{4})/g, '$1 ').trim()

function Codes({ codes, onDone }) {
  const toast = useToast()
  const text = codes.join('\n')
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`Ella’s Couture · two-step backup codes\nEach code works once.\n\n${text}\n`], { type: 'text/plain' })); a.download = 'ellas-couture-backup-codes.txt'; a.click() }
  return (
    <div className="vs" style={{ '--g': '16px' }}>
      <Banner tone="amber" icon="alert" title="Save these backup codes now.">They are shown only once. Each one lets you sign in if you lose your phone.</Banner>
      <div className="g2" style={{ gap: 8 }}>{codes.map((c) => <code key={c} className="mchip" style={{ justifyContent: 'center', fontSize: 16, letterSpacing: '.08em', fontWeight: 800 }}>{c}</code>)}</div>
      <div className="hs wrapx"><Btn icon="copy" onClick={() => { navigator.clipboard?.writeText(text); toast('Codes copied') }}>Copy</Btn><Btn icon="download" onClick={download}>Download</Btn><Btn icon="print" onClick={() => window.print()}>Print</Btn><span className="sp" /><Btn variant="gold" icon="check" onClick={onDone}>I’ve saved them</Btn></div>
    </div>
  )
}

// Turn two-step verification on or off, and manage backup codes. `forced` = shown because the studio requires it.
export default function MfaSetup({ forced = false, onChange }) {
  const { staff, adoptSession, refreshProfile } = useAuth(), toast = useToast()
  const [st, setSt] = useState(null), [setup, setSetup] = useState(null), [code, setCode] = useState(''), [codes, setCodes] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [off, setOff] = useState(false), [offCode, setOffCode] = useState('')
  const load = () => api('/admin/security/status').then(setSt).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const codeRef = useRef(null)

  const start = async () => { setErr(''); setBusy(true); try { setSetup(await api('/admin/security/mfa/start', { method: 'POST' })); setTimeout(() => codeRef.current?.focus(), 100) } catch (e) { setErr(e.message) } setBusy(false) }
  const confirm = async (c = code) => {
    setErr(''); setBusy(true)
    try { const r = await api('/admin/security/mfa/confirm', { method: 'POST', body: { code: c } }); await adoptSession(r.token); setCodes(r.backupCodes); setSetup(null); setCode(''); await load(); onChange?.() } catch (e) { setErr(e.message); setCode('') }
    setBusy(false)
  }
  const turnOff = async () => { setErr(''); setBusy(true); try { await api('/admin/security/mfa/disable', { method: 'POST', body: { code: offCode } }); toast('Two-step verification is off'); setOff(false); setOffCode(''); await load(); onChange?.() } catch (e) { setErr(e.message) } setBusy(false) }
  const regen = async () => { setErr(''); try { setCodes((await api('/admin/security/mfa/backup-codes', { method: 'POST' })).backupCodes); load() } catch (e) { setErr(e.message) } }
  const policy = async (v) => { try { await api('/admin/security/policy', { method: 'PUT', body: { require_2fa: v } }); toast(v ? 'Everyone must now use two-step verification' : 'No longer required'); load() } catch (e) { toast(e.message, { tone: 'rose' }) } }

  if (!st) return err ? <Msg>{err}</Msg> : <Loading rows={1} h={160} />
  if (codes) return <Card title="Backup codes" big><Codes codes={codes} onDone={() => { setCodes(null); refreshProfile() }} /></Card>

  return (
    <div className="vs" style={{ '--g': '16px' }}>
      <Card title="Two-step verification" big action={st.enabled ? <Chip tone="t-sage" dot>On</Chip> : <Chip tone="t-amber" dot>Off</Chip>}>
        {forced && !st.enabled && <div style={{ marginBottom: 14 }}><Banner tone="amber" icon="lock" title="Required by the studio.">Set this up to continue to the admin.</Banner></div>}
        {!st.enabled && !setup && (
          <div className="vs" style={{ '--g': '14px' }}>
            <p className="mute2" style={{ fontSize: 14.5 }}>Even if someone learns your password, they cannot sign in without the 6-digit code from your phone. It takes about a minute. You will need an authenticator app such as Google Authenticator, Microsoft Authenticator, Authy or 1Password.</p>
            <Msg>{err}</Msg>
            <Btn variant="gold" icon="lock" busy={busy} onClick={start} style={{ width: 'fit-content' }}>Set up two-step verification</Btn>
          </div>
        )}
        {setup && (
          <div className="vs" style={{ '--g': '18px' }}>
            <div className="hs wrapx" style={{ alignItems: 'flex-start', gap: 24 }}>
              <QrCode text={setup.uri} size={190} />
              <div className="vs sp" style={{ minWidth: 240, '--g': '12px' }}>
                <div><b>1. Scan this code</b><div className="mute" style={{ fontSize: 13.5 }}>Open your authenticator app and add an account by scanning.</div></div>
                <div><b>Can’t scan?</b><div className="mute" style={{ fontSize: 13.5, marginBottom: 6 }}>Type this key into the app instead:</div><code className="mchip" style={{ fontSize: 15, letterSpacing: '.1em', fontWeight: 800, wordBreak: 'break-all' }}>{group(setup.secret)}</code>
                  <div style={{ marginTop: 8 }}><a className="link" style={{ fontSize: 13.5 }} href={setup.uri}>On this phone? Open in your authenticator app</a></div></div>
              </div>
            </div>
            <div><b>2. Enter the 6-digit code it shows</b>
              <div className="hs" style={{ alignItems: 'flex-start', marginTop: 10, maxWidth: 360 }}>
                <div className="sp"><Field ref={codeRef} label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6) confirm(v) }} /></div>
                <Btn variant="gold" style={{ height: 54 }} busy={busy} disabled={code.length !== 6} onClick={() => confirm()}>Verify</Btn>
              </div></div>
            <Msg>{err}</Msg>
            <div><Btn variant="ghost" size="sm" onClick={() => { setSetup(null); setErr('') }}>Cancel</Btn></div>
          </div>
        )}
        {st.enabled && (
          <div className="vs" style={{ '--g': '14px' }}>
            <p className="mute2" style={{ fontSize: 14.5 }}>Turned on{st.enabledAt ? ` ${fmtDate(String(st.enabledAt).slice(0, 10))}` : ''}. You will be asked for a code each time you sign in.</p>
            <div className="opt" style={{ border: 0, padding: 0 }}><span className="ic"><Icon n="copy" /></span><span className="sp"><b>Backup codes</b><span>{st.backupLeft} unused. Use one if you lose your phone.</span></span><Btn size="sm" onClick={regen}>Make new codes</Btn></div>
            <Msg>{err}</Msg>
            {!forced && (off ? (
              <div className="hs" style={{ alignItems: 'flex-start', maxWidth: 420 }}><div className="sp"><Field label="Enter a code to turn off" inputMode="numeric" value={offCode} onChange={(e) => setOffCode(e.target.value.replace(/[^\w-]/g, ''))} /></div><Btn variant="dng" style={{ height: 54 }} busy={busy} disabled={offCode.length < 6} onClick={turnOff}>Turn off</Btn></div>
            ) : <Btn variant="dng" size="sm" style={{ width: 'fit-content' }} onClick={() => setOff(true)}>Turn off…</Btn>)}
          </div>
        )}
      </Card>

      {staff === 'owner' && st.enabled && !forced && (
        <Card title="Studio rule" big>
          <div className="opt" style={{ border: 0, padding: 0 }}><span className="ic"><Icon n="users" /></span><span className="sp"><b>Require two-step verification for everyone</b><span>Team members without it must set it up before they can use the admin.</span></span><Switch on={st.required} onChange={policy} label="Require two-step verification" /></div>
        </Card>
      )}
    </div>
  )
}
