// "Where did you hear about us?" without tracking people: remember, on this device only, the first place a visit came from
// (a ?utm_source= link, or the website that sent them) and attach that one short label to the enquiries they make.
const KEY = 'ec_src', SENT = 'ec_src_sent', DAYS = 90
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && Date.now() - v.t < DAYS * 864e5 ? v : null } catch { return null } }

export function captureSource() {
  try {
    const q = new URLSearchParams(location.search), own = location.hostname.replace(/^www\./, '')
    let raw = q.get('utm_source') || q.get('ref') || q.get('source') || ''
    if (raw === 'pwa') raw = '' // that is just the installed app opening, not a marketing source
    if (!raw && document.referrer) { try { const h = new URL(document.referrer).hostname.replace(/^www\./, ''); if (h && h !== own && !h.endsWith(`.${own}`)) raw = h } catch { /* ignore */ } }
    const cur = read()
    if (!cur || (cur.v === 'direct' && raw)) { if (raw || !cur) localStorage.setItem(KEY, JSON.stringify({ v: (raw || 'direct').slice(0, 60), t: Date.now() })) } // first touch wins, but a real source upgrades "direct"
  } catch { /* storage blocked: skip */ }
}
export const getSource = () => read()?.v || ''

// Once, after a customer signs in: tell the server how they first arrived (it keeps the first answer).
export function sendAttribution(api) {
  try { const s = getSource(); if (!s || localStorage.getItem(SENT) === s) return; api('/me/attribution', { method: 'POST', body: { source: s } }).then(() => localStorage.setItem(SENT, s)).catch(() => {}) } catch { /* ignore */ }
}
