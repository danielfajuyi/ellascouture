import { useEffect, useState } from 'react'
import Icon from './ui/Icon'
import { Btn, Card } from './ui/kit'
import { canPromptInstall, isIOS, isStandalone, promptInstall } from '../lib/pwa'

const KEY = 'ec_install_dismissed'
const dismissed = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 30 * 864e5 } catch { return false } }

// "Add to your phone": one tap on Android and desktop, two short steps on iPhone.
export default function InstallCard() {
  const [, force] = useState(0), [gone, setGone] = useState(dismissed()), [ios, setIos] = useState(false)
  useEffect(() => { setIos(isIOS()); const f = () => force((n) => n + 1); window.addEventListener('pwa-installable', f); return () => window.removeEventListener('pwa-installable', f) }, [])
  if (gone || isStandalone() || !(canPromptInstall() || ios)) return null
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())) } catch { /* ignore */ } setGone(true) }
  return (
    <Card>
      <div className="hs" style={{ alignItems: 'flex-start' }}>
        <span className="stat-ic" style={{ '--c': 'var(--t-gold)' }}><Icon n="download" /></span>
        <div className="sp"><b>Keep the studio in your pocket</b>
          <p className="mute" style={{ fontSize: 14, margin: '4px 0 12px' }}>{ios && !canPromptInstall() ? 'Tap the Share button in Safari, then “Add to Home Screen”. You’ll get an app icon and can turn on notifications.' : 'Add Ella’s Couture to your home screen for one-tap access to your orders and fittings.'}</p>
          <div className="hs" style={{ '--g': '8px' }}>{canPromptInstall() && <Btn variant="gold" size="sm" onClick={async () => { await promptInstall(); force((n) => n + 1) }}>Install the app</Btn>}<Btn variant="ghost" size="sm" onClick={close}>Not now</Btn></div>
        </div>
      </div>
    </Card>
  )
}
