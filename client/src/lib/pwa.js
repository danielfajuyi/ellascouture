// Installable app + push notifications (browser side).
let deferred = null
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; window.dispatchEvent(new Event('pwa-installable')) })
if (typeof window !== 'undefined') window.addEventListener('appinstalled', () => { deferred = null; window.dispatchEvent(new Event('pwa-installable')) })

export function registerSW() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
export const canPromptInstall = () => Boolean(deferred)
export async function promptInstall() { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice; deferred = null; return r.outcome === 'accepted' }
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const toKey = (b64) => { const p = '='.repeat((4 - (b64.length % 4)) % 4), s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map((c) => c.charCodeAt(0))) }
export async function currentSubscription() { if (!pushSupported()) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null }
export async function enablePush(api) {
  const { enabled, key } = await api('/push/key')
  if (!enabled) throw new Error('Notifications are not switched on for this site yet.')
  if ((await Notification.requestPermission()) !== 'granted') throw Object.assign(new Error('Notifications are blocked. Allow them in your browser or phone settings, then try again.'), { denied: true })
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }))
  await api('/me/push/subscribe', { method: 'POST', body: sub.toJSON() })
  return sub
}
export async function disablePush(api) {
  const sub = await currentSubscription()
  if (!sub) return
  await api('/me/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {})
  await sub.unsubscribe()
}
