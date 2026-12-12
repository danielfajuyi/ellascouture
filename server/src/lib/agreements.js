// Sending an agreement (database side). The rules themselves live in agreementCore.js.
import { db } from './db.js'
import { must } from './util.js'
import { addEvent, tell } from './inbox.js'
import { getSetting } from './settings.js'
import * as A from './agreementCore.js'

const fail = (msg, status = 400) => Object.assign(new Error(msg), { status })

export async function sendAgreement({ kind, order, client, by, templateId = null, images = null, expiresDays = null }) {
  if (!A.KINDS.includes(kind)) throw fail('Unknown agreement type')
  if (!order?.id) throw fail('Order not found', 404)
  const now = new Date().toISOString()
  const [estimator, policy, business] = await Promise.all([getSetting('estimator'), getSetting('policy'), getSetting('business')])
  let snapshot, title, template = null, days = expiresDays
  if (kind === 'quote') {
    if (!(Number(order.total_ngn) > 0)) throw fail('Set a price on the order first, then send the quote.')
    const pct = Number(policy.deposit_pct) || 50
    days ||= Number(estimator.valid_days) || 14
    snapshot = A.buildQuoteSnapshot(order, { depositPct: pct, validDays: days, now })
    title = `Quote ${snapshot.order_code}`
  } else if (kind === 'design') {
    let imgs = Array.isArray(images) ? images : null
    if (!imgs) {
      const media = await db.from('fitting_media').select('url,kind').eq('order_id', order.id).order('created_at', { ascending: false }).limit(12)
      imgs = [...(order.inspiration_urls || []), ...((media.data || []).filter((m) => m.kind !== 'video').map((m) => m.url))]
    }
    imgs = imgs.filter((u) => typeof u === 'string' && /^https:\/\//.test(u))
    const d = order.details || {}
    if (!imgs.length && !(d.silhouette || d.fabric || d.notes)) throw fail('Add design details or photos to the order first, so there is something to approve.')
    snapshot = A.buildDesignSnapshot(order, imgs)
    days ||= 30
    title = `Design approval ${snapshot.order_code}`
  } else {
    if (!(Number(order.total_ngn) > 0)) throw fail('Set a price on the order before sending a contract.')
    if (templateId) template = must(await db.from('contract_templates').select('*').eq('id', templateId).eq('active', true).maybeSingle())
    else template = must(await db.from('contract_templates').select('*').eq('active', true).order('is_default', { ascending: false }).order('created_at').limit(1)).at?.(0) || null
    if (templateId && !template) throw fail('That contract template is not available.', 404)
    snapshot = A.buildContractSnapshot({ template, order, client, business: business.name || 'Ella’s Couture', policy })
    days ||= 30
    title = `${snapshot.title} · ${snapshot.order_code}`
  }
  // Only one open copy of each kind per order: sending again withdraws the old one.
  const prev = await db.from('agreements').select('version').eq('order_id', order.id).eq('kind', kind).order('version', { ascending: false }).limit(1)
  const version = (prev.data?.[0]?.version || 0) + 1
  const old = await db.from('agreements').update({ status: 'superseded' }).eq('order_id', order.id).eq('kind', kind).eq('status', 'pending').select('id')
  const row = must(await db.from('agreements').insert({
    kind, order_id: order.id, order_code: snapshot.order_code, client_id: order.client_id, client_name: client?.full_name || null, version, supersedes_id: old.data?.[0]?.id || null,
    title, snapshot, snapshot_hash: A.hashSnapshot(snapshot), template_id: template?.id || null, sent_by: by?.id || null, sent_by_name: by?.full_name || null, expires_at: A.newExpiry(now, days),
  }).select().single())
  await addEvent(order.id, { kind: 'agreement', title: kind === 'quote' ? 'Quote sent for your approval' : kind === 'design' ? 'Design sent for your approval' : 'Contract sent for your signature', detail: `Version ${version}`, actor: by?.full_name })
  await tell(order.client_id, { title: kind === 'quote' ? `Your quote is ready · ${snapshot.order_code}` : kind === 'design' ? `Please approve your design · ${snapshot.order_code}` : `Your contract is ready to sign · ${snapshot.order_code}`, body: 'Open it from your dashboard to review and respond.', link: `/dashboard/agreements/${row.id}`, kind: 'agreement' })
  return row
}
