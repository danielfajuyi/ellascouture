import { db } from './db.js'

// Defaults used until the studio saves its own settings. Everything here can be edited in Admin > Settings.
export const DEFAULTS = {
  business: { name: 'Ella’s Couture', tagline: '...simply adorable', logo: '', phone: '', email: '', address: '', whatsapp: '', instagram: '', hours: '', tax_id: '' },
  invoice: { prefix: 'EC', terms: 'Payment due within 7 days', currency: 'NGN', bank_name: '', account_name: '', account_number: '', footer_note: 'Thank you for choosing Ella’s Couture.' },
  measure: { unit: 'in', fields: null },
  notify: { due_reminders: true, reminder_time: '09:00', whatsapp: true, sms: false, email: false, weekly_summary: true },
  site: { hero_image: '', about_image: '', story: '', announcement: '', gallery: [] },
}

export async function getSetting(key) {
  try {
    const { data, error } = await db.from('settings').select('value').eq('key', key).maybeSingle()
    if (error) return { ...DEFAULTS[key] }
    return { ...DEFAULTS[key], ...(data?.value || {}) }
  } catch { return { ...DEFAULTS[key] } }
}

export async function putSetting(key, value) {
  const { data, error } = await db.from('settings').upsert({ key, value, updated_at: new Date().toISOString() }).select().single()
  if (error) throw Object.assign(new Error(error.message.includes('settings') ? 'Run server/supabase/migration_v4.sql in Supabase first.' : error.message), { status: 400 })
  return { ...DEFAULTS[key], ...data.value }
}

export const SETTING_KEYS = Object.keys(DEFAULTS)
