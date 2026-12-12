import { db } from './db.js'
import { DEFAULT_TEMPLATES, DEFAULT_FOLLOWUPS } from './followupsCore.js'
import { DEFAULT_ESTIMATOR } from './estimatorCore.js'
import { DEFAULT_TIMELINE } from './timelineCore.js'
import { DEFAULT_POLICY } from './policyCore.js'

// Defaults used until the studio saves its own settings. Everything here can be edited in Admin > Settings.
export const DEFAULTS = {
  business: { name: 'Ella’s Couture', tagline: '...simply adorable', logo: '', phone: '', email: '', address: '', whatsapp: '', instagram: '', hours: '', tax_id: '' },
  invoice: { prefix: 'EC', terms: 'Payment due within 7 days', currency: 'NGN', bank_name: '', account_name: '', account_number: '', footer_note: 'Thank you for choosing Ella’s Couture.' },
  measure: { unit: 'in', fields: null },
  notify: { due_reminders: true, reminder_time: '09:00', whatsapp: true, sms: false, email: false, weekly_summary: true },
  site: { hero_image: '', about_image: '', story: '', announcement: '', gallery: [] },
  security: { require_2fa: false },
  costing: { target_margin: 35 },
  tax: { exempt_income: ['Gift card'], receipt_threshold: 5000 },
  messages: { ...DEFAULT_TEMPLATES },
  followups: { ...DEFAULT_FOLLOWUPS },
  estimator: { ...DEFAULT_ESTIMATOR },
  timeline: { ...DEFAULT_TIMELINE },
  policy: { ...DEFAULT_POLICY },
}

const cache = new Map() // key -> { v, t }: settings are read on almost every request, so keep them for 30 seconds
export async function getSetting(key) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.t < 30_000) return hit.v
  let v
  try {
    const { data, error } = await db.from('settings').select('value').eq('key', key).maybeSingle()
    v = error ? { ...DEFAULTS[key] } : { ...DEFAULTS[key], ...(data?.value || {}) }
  } catch { v = { ...DEFAULTS[key] } }
  cache.set(key, { v, t: Date.now() })
  return v
}

export async function putSetting(key, value) {
  const { data, error } = await db.from('settings').upsert({ key, value, updated_at: new Date().toISOString() }).select().single()
  if (error) throw Object.assign(new Error(error.message.includes('settings') ? 'Run server/supabase/migration_v4.sql in Supabase first.' : error.message), { status: 400 })
  cache.delete(key)
  return { ...DEFAULTS[key], ...data.value }
}

export const SETTING_KEYS = Object.keys(DEFAULTS)
