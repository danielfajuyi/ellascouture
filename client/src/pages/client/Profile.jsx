import { useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Btn, Card, Field, Msg, Page, Seg, Switch } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { waLink } from '../../lib/format'
import { useUnit } from '../../lib/useMeasure'
import PushToggle from '../../components/PushToggle'
import InstallCard from '../../components/InstallCard'

export default function Profile() {
  const { profile, refreshProfile, signOut } = useAuth(), { theme, setTheme } = useTheme(), { business } = useConfig(), toast = useToast(), [unit, setUnit] = useUnit()
  const [f, setF] = useState({ full_name: profile?.full_name || '', phone: profile?.phone || '', birthday: profile?.birthday || '', address: profile?.address || '' }), [prefs, setPrefs] = useState({ whatsapp: true, sms: false, ...(profile?.prefs || {}) }), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async () => { setBusy(true); setErr(''); try { await api('/me', { method: 'PATCH', body: { ...f, birthday: f.birthday || null, prefs } }); await refreshProfile(); toast('Profile saved') } catch (e) { setErr(e.message) } setBusy(false) }
  return (
    <Page kicker="Your details" title="Profile" actions={<Btn variant="gold" busy={busy} onClick={save}>Save changes</Btn>}>
      <div style={{ maxWidth: 720 }} className="vs">
        <Card title="About you" big><div className="vs" style={{ '--g': '14px' }}><Field label="Full name" value={f.full_name} onChange={set('full_name')} /><Field label="Email" value={profile?.email || ''} disabled /><div className="fgrid c2"><Field label="Phone / WhatsApp" value={f.phone} onChange={set('phone')} /><Field label="Birthday" type="date" value={f.birthday} onChange={set('birthday')} hint="We like to send a little something 🎂" /></div><Field label="Address (for deliveries)" value={f.address} onChange={set('address')} /><Msg>{err}</Msg></div></Card>
        <Card title="Notifications & app" big><div className="vs" style={{ '--g': '14px' }}><PushToggle /><InstallCard /></div></Card>
        <Card title="Preferences" big>
          <div className="opt"><span className="ic"><Icon n="ruler" /></span><span className="sp"><b>Measurement units</b><span>Used everywhere you see measurements</span></span><Seg id="pu" value={unit} onChange={setUnit} items={[['in', 'in'], ['cm', 'cm']]} /></div>
          <div className="opt"><span className="ic"><Icon n={theme === 'dark' ? 'moon' : 'sun'} /></span><span className="sp"><b>Appearance</b><span>Light or dark</span></span><Seg id="pt" value={theme} onChange={setTheme} items={[['light', '', 'sun', 'Light'], ['dark', '', 'moon', 'Dark']]} /></div>
          <div className="opt"><span className="ic"><Icon n="whatsapp" /></span><span className="sp"><b>WhatsApp updates</b><span>Stage changes and fitting reminders</span></span><Switch on={prefs.whatsapp} onChange={(v) => setPrefs({ ...prefs, whatsapp: v })} /></div>
          <div className="opt"><span className="ic"><Icon n="msg" /></span><span className="sp"><b>SMS updates</b><span>Text messages for important changes</span></span><Switch on={prefs.sms} onChange={(v) => setPrefs({ ...prefs, sms: v })} /></div>
        </Card>
        <div className="hs wrapx">{business.whatsapp && <a className="bt" href={waLink(business.whatsapp, 'Hello Ella’s Couture, ')} target="_blank" rel="noreferrer"><Icon n="whatsapp" />Chat with the studio</a>}<Btn variant="dng" icon="logout" onClick={signOut}>Sign out</Btn></div>
      </div>
    </Page>
  )
}
