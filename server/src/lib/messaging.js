// Optional SMS (Termii) and WhatsApp Cloud API senders. Both need keys in server/.env.
export function normalizePhone(raw = '') {
  let d = String(raw).replace(/\D/g, '')
  if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1) // Nigerian local format
  return d.length >= 10 ? d : null
}

export async function sendSms(to, body) {
  const key = process.env.TERMII_API_KEY
  if (!key) throw Object.assign(new Error('SMS is not configured (set TERMII_API_KEY)'), { status: 503 })
  const res = await fetch('https://api.ng.termii.com/api/sms/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, from: process.env.TERMII_SENDER_ID, sms: body, type: 'plain', channel: 'generic', api_key: key }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(j.message || 'SMS failed'), { status: 502 })
  return j
}

export async function sendWhatsApp(to, { template, language = 'en', params = [] }) {
  const token = process.env.WHATSAPP_TOKEN, id = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !id) throw Object.assign(new Error('WhatsApp is not configured (set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID)'), { status: 503 })
  const res = await fetch(`https://graph.facebook.com/v20.0/${id}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: { name: template, language: { code: language }, components: params.length ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] : undefined },
    }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(j.error?.message || 'WhatsApp failed'), { status: 502 })
  return j
}
