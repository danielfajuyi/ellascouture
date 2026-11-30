export const naira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })
export const nairaK = (n) => { const v = Number(n || 0), a = Math.abs(v); return a >= 1e6 ? `₦${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e3 ? `₦${(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k` : `₦${v}` }
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseYmd = (s) => new Date(`${String(s).slice(0, 10)}T12:00:00`)
export const fmtDate = (s, o = { day: 'numeric', month: 'short', year: 'numeric' }) => (s ? parseYmd(s).toLocaleDateString(undefined, o) : '—')
export const fmtDay = (s) => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long' })
export const fmtTime = (s) => new Date(s).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '?'
export const first = (name = '') => String(name).trim().split(' ')[0] || ''
export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
export const plural = (n, a, b) => `${n} ${n === 1 ? a : b || a + 's'}`

export function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`
  return fmtDate(iso.slice(0, 10))
}
export function daysFrom(dateStr) { // negative = past
  if (!dateStr) return null
  const t = new Date(); t.setHours(12, 0, 0, 0)
  return Math.round((parseYmd(dateStr) - t) / 864e5)
}
export function downloadCsv(name, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }))
  a.download = name; a.click()
}
export function downloadIcs(name, { title, date, time = '10:00', minutes = 60, location = '', details = '' }) {
  const [h, m] = time.split(':').map(Number), d = date.replace(/-/g, '')
  const end = new Date(0, 0, 0, h, m + minutes)
  const p = (n) => String(n).padStart(2, '0')
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ellas Couture//EN', 'BEGIN:VEVENT', `UID:${Date.now()}@ellascouture`, `DTSTAMP:${d}T000000`, `DTSTART:${d}T${p(h)}${p(m)}00`, `DTEND:${d}T${p(end.getHours())}${p(end.getMinutes())}00`, `SUMMARY:${title}`, `LOCATION:${location}`, `DESCRIPTION:${details}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = name; a.click()
}
export const waLink = (phone, text = '') => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '234')}${text ? `?text=${encodeURIComponent(text)}` : ''}`
export const phoneDigits = (phone) => String(phone || '').replace(/\D/g, '').replace(/^0/, '234')
// Opens the phone's messaging app with the number and text filled in (works on Android and iPhone).
export const smsLink = (phone, text = '') => `sms:+${phoneDigits(phone)}?&body=${encodeURIComponent(text)}`
