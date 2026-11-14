import { db } from './db.js'
import { sendSms, sendWhatsApp, normalizePhone } from './messaging.js'

// AUTO_NOTIFY=off | sms | whatsapp. Automatic messages never block the main action.
export const autoMode = () => (process.env.AUTO_NOTIFY || 'off').toLowerCase()

export async function notifyPhone(phone, { text, template, params = [] }) {
  const mode = autoMode()
  if (mode !== 'sms' && mode !== 'whatsapp') return { skipped: 'AUTO_NOTIFY is off' }
  const to = normalizePhone(phone)
  if (!to) return { skipped: 'no phone number' }
  let status = 'sent', error = null
  try {
    if (mode === 'sms') await sendSms(to, text)
    else if (template) await sendWhatsApp(to, { template, params })
    else return { skipped: 'no WhatsApp template configured' }
  } catch (e) { status = 'failed'; error = e.message }
  await db.from('message_log').insert({ channel: mode, to_addr: to, body: text || `template: ${template} ${JSON.stringify(params)}`, status, error })
  return { status, error }
}
