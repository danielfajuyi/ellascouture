// Follow-ups: the daily list of messages worth sending to customers.
// This file is PURE (no database): give it data, get back the list. That makes the rules easy to test.
// The studio sends the messages itself (WhatsApp / SMS from its own phone), so there is no paid service.

import { buildTimeline } from './timelineCore.js'

export const DEFAULT_TEMPLATES = {
  balance: 'Hello {name}, a gentle reminder from {business}: {amount} is outstanding on {order} ({piece}). Your invoice: {link} Thank you! 🤍',
  balance_overdue: 'Hello {name}, your {order} ({piece}) was due on {date} and {amount} is still outstanding. Kindly settle when you can. Your invoice: {link} Thank you.',
  delivery: 'Hello {name}, your {piece} ({order}) is scheduled for {date}. {balance_line}Please confirm a convenient time for pickup or delivery.',
  ready: 'Hello {name}, good news! Your {piece} ({order}) is ready. {balance_line}When would you like to collect it?',
  fitting: 'Hello {name}, a reminder of your {type} at {business} on {date} at {time}. Reply to confirm, or let us know if you need to reschedule.',
  reschedule: 'Hello {name}, we have noted your new {type} time: {date} at {time}. See you then! 🤍',
  birthday: 'Happy birthday {name}! 🎉 Wishing you a beautiful year ahead. With love, {business}',
  quote: 'Hello {name}, following up on the quote for your {piece} ({order}): {amount}. Happy to answer any questions or adjust the design. Your invoice: {link}',
  payment: 'Hello {name}, we noticed your payment for {order} did not go through. Need a hand completing it? Your invoice: {link}',
  quote_draft: 'Hello {name}, we noticed you started a quote request for a {piece} but did not finish. You can pick up exactly where you left off: {link} Happy to answer any questions. 🤍',
  approval: 'Hello {name}, your {what} for {order} ({piece}) is waiting for your approval. You can review it and respond here: {link} Thank you!',
  event: 'Hello {name}, your {event} is {days} days away. To have your {piece} ready in time, {ask} {link}',
  measure: 'Hello {name}, a gentle reminder to enter your measurements{for_piece}. It takes about 10 minutes and the guide shows you exactly how: {link}',
  delivered: 'Hello {name}, thank you for choosing {business}! We hope you love your {piece}. Would you share a few words about your experience? It takes a minute: {review_link} 🤍',
}
export const KINDS = Object.keys(DEFAULT_TEMPLATES).filter((k) => k !== 'balance_overdue')
export const DEFAULT_FOLLOWUPS = {
  types: Object.fromEntries(KINDS.map((k) => [k, true])),
  quote_after_days: 3, delivery_days: 3, balance_days_before_due: 7, quote_draft_after_hours: 3, approval_after_days: 2, measure_after_days: 3,
}
// Days before the same reminder shows up again after you mark it sent. 3650 = once only.
export const COOLDOWN_DAYS = { balance: 3, delivery: 2, ready: 2, quote: 3, payment: 2, fitting: 1, reschedule: 3650, birthday: 3650, delivered: 10, quote_draft: 5, approval: 3, event: 7, measure: 4 }
export const TONE = { balance: 'rose', ready: 'sage', delivery: 'amber', fitting: 'plum', reschedule: 'plum', birthday: 'gold', quote: 'sky', payment: 'rose', delivered: 'sage', quote_draft: 'sky', approval: 'amber', event: 'rose', measure: 'sky' }

const DAY = 86_400_000
const dayNum = (s) => Math.round(Date.parse(`${String(s).slice(0, 10)}T12:00:00Z`) / DAY)
export const daysBetween = (a, b) => dayNum(b) - dayNum(a) // b - a
const money = (n) => `₦${Number(n || 0).toLocaleString('en-NG')}`
const nice = (s) => new Date(`${String(s).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const pad = (n) => String(n).padStart(4, '0')
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there'

export function render(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k]))).replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').trim()
}
export const orderCode = (o) => (o.order_no ? `ORD-${pad(o.order_no)}` : String(o.id || '').slice(0, 8))
export function pieceOf(o) {
  const it = (o.items || []).find((i) => i?.name)
  return it?.name || o.products?.name || o.details?.silhouette || 'order'
}

export function computeFollowups({ nowMs, today, reviewed = [], orders = [], bookings = [], birthdays = [], pendingPayments = [], quotedAt = {}, log = [], templates = {}, settings = {}, site = '', business = 'Ella’s Couture', quoteDrafts = [], agreements = [], timelineConfig, measured = [], measureRequests = [] }) {
  const cfg = { ...DEFAULT_FOLLOWUPS, ...settings, types: { ...DEFAULT_FOLLOWUPS.types, ...(settings.types || {}) } }
  const tpl = { ...DEFAULT_TEMPLATES, ...templates }
  const on = (k) => cfg.types[k] !== false
  const items = []
  const push = (it) => items.push(it)
  const mk = (kind, ref, fields, vars, tplKey = kind) => ({
    id: `${kind}:${ref}`, kind, ref, tone: TONE[kind], ...fields,
    message: render(tpl[tplKey], { business, ...vars }),
  })

  const readyOrders = new Set(), reviewedSet = new Set(reviewed)
  // A quote that is waiting for approval gets the approval nudge, not a second "unanswered quote" one.
  const approvalOrders = new Set(on('approval') ? agreements.filter((a) => a.status === 'pending' && a.kind === 'quote').map((a) => a.order_id) : [])
  for (const o of orders) {
    if (o.status === 'cancelled') continue
    const total = Number(o.total_ngn || 0), paid = Number(o.paid_ngn || 0), balance = Math.max(0, total - paid)
    const active = !o.archived && o.status !== 'completed'
    const client = { id: o.client_id, name: o.profiles?.full_name || 'Customer', phone: o.profiles?.phone || '' }
    const ord = { id: o.id, code: orderCode(o), title: pieceOf(o) }
    const link = o.share_token && total > 0 ? `${site}/invoice/${o.share_token}` : ''
    const vars = { name: firstName(client.name), amount: money(balance), order: ord.code, piece: ord.title, date: o.due_date ? nice(o.due_date) : '', link, review_link: o.share_token ? `${site}/review/${o.share_token}` : '', balance_line: balance > 0 ? `${money(balance)} is outstanding. ` : '' }
    const dueIn = o.due_date ? daysBetween(today, o.due_date) : null

    if (on('ready') && active && o.stage === 'Ready') {
      readyOrders.add(o.id)
      push(mk('ready', o.id, { priority: 1, title: `${client.name}’s ${ord.title} is ready`, detail: balance > 0 ? `${money(balance)} still to pay` : 'Fully paid', client, order: ord, amount: balance || null, due: o.due_date }, vars))
    }
    if (on('balance') && total > 0 && balance > 0) {
      const overdue = dueIn != null && dueIn < 0 && active
      const near = dueIn != null && dueIn <= cfg.balance_days_before_due && active
      const reason = overdue ? 'overdue' : o.status === 'completed' ? 'delivered' : o.stage === 'Ready' ? 'ready' : near ? 'near' : null
      // A "ready" message already mentions the balance, so only add a separate reminder once it is overdue.
      if (reason && !(reason === 'ready' && readyOrders.has(o.id))) {
        push(mk('balance', o.id, { priority: reason === 'near' ? 2 : 1, title: `${client.name} owes ${money(balance)}`, detail: overdue ? `${ord.code} was due ${Math.abs(dueIn)} day${Math.abs(dueIn) === 1 ? '' : 's'} ago` : o.status === 'completed' ? `${ord.code} delivered, balance unpaid` : dueIn != null ? `${ord.code} due ${dueIn === 0 ? 'today' : `in ${dueIn} day${dueIn === 1 ? '' : 's'}`}` : ord.code, client, order: ord, amount: balance, due: o.due_date }, vars, overdue ? 'balance_overdue' : 'balance'))
      }
    }
    if (on('delivery') && active && o.stage !== 'Ready' && dueIn != null && dueIn >= 0 && dueIn <= cfg.delivery_days) {
      push(mk('delivery', o.id, { priority: 2, title: `${ord.title} due ${dueIn === 0 ? 'today' : dueIn === 1 ? 'tomorrow' : `in ${dueIn} days`}`, detail: `${client.name} · ${o.stage}`, client, order: ord, amount: balance || null, due: o.due_date }, vars))
    }
    if (on('quote') && !approvalOrders.has(o.id) && ['quoted', 'pending_payment'].includes(o.status) && total > 0 && paid === 0) {
      const since = String(quotedAt[o.id] || o.created_at || '').slice(0, 10)
      const age = since ? daysBetween(since, today) : 0
      if (age >= cfg.quote_after_days) push(mk('quote', o.id, { priority: 3, title: `${client.name} has not replied to the ${money(total)} quote`, detail: `${ord.code} · sent ${age} day${age === 1 ? '' : 's'} ago`, client, order: ord, amount: total, due: null }, { ...vars, amount: money(total) }))
    }
    // Two to thirty days after delivery, if they have not reviewed yet: thank them and ask for a review.
    if (on('delivered') && o.status === 'completed' && o.delivered_on && !reviewedSet.has(o.id)) {
      const since = daysBetween(o.delivered_on, today)
      if (since >= 2 && since <= 30) push(mk('delivered', o.id, { priority: 3, title: `Ask ${firstName(client.name)} for a review`, detail: `${ord.code} delivered ${nice(o.delivered_on)}`, client, order: ord, amount: null, due: null }, vars))
    }
  }

  const orderById = Object.fromEntries(orders.map((o) => [o.id, o]))
  if (on('payment')) {
    const seen = new Set()
    for (const p of pendingPayments) {
      const o = orderById[p.order_id]
      if (!o || seen.has(o.id)) continue
      const ageMin = (nowMs - Date.parse(p.created_at)) / 60000
      const balance = Math.max(0, Number(o.total_ngn || 0) - Number(o.paid_ngn || 0))
      if (ageMin < 60 || ageMin > 5 * 1440 || balance <= 0 || o.status === 'cancelled') continue
      seen.add(o.id)
      const client = { id: o.client_id, name: o.profiles?.full_name || 'Customer', phone: o.profiles?.phone || '' }
      const ord = { id: o.id, code: orderCode(o), title: pieceOf(o) }
      push(mk('payment', o.id, { priority: 2, title: `${client.name} started paying but did not finish`, detail: `${ord.code} · ${money(p.amount_ngn)} checkout left open`, client, order: ord, amount: balance, due: null }, { name: firstName(client.name), order: ord.code, piece: ord.title, link: o.share_token ? `${site}/invoice/${o.share_token}` : '' }))
    }
  }

  // ---- Phase 3: unfinished quote requests, unanswered approvals, event dates that need attention
  if (on('quote_draft')) {
    for (const d of quoteDrafts) {
      if (d.status !== 'draft' || d.order_id || !d.name || !(d.phone || d.email)) continue
      const hours = (nowMs - Date.parse(d.updated_at || d.created_at)) / 3_600_000
      if (hours < cfg.quote_draft_after_hours || hours > 14 * 24) continue
      const piece = [d.inputs?.silhouette, d.inputs?.occasion === 'Bridal' ? 'bridal gown' : 'outfit'].filter(Boolean).join(' ')
      const client = { id: d.client_id || null, name: d.name, phone: d.phone || '' }
      push(mk('quote_draft', d.id, { priority: 3, title: `${d.name} started a quote request but did not finish`, detail: `${piece || 'A piece'} · ${hours < 48 ? `${Math.round(hours)} hours ago` : `${Math.round(hours / 24)} days ago`}${d.phone ? '' : ' · email only'}`, client, order: null, amount: null, due: null }, { name: firstName(d.name), piece: piece || 'piece', link: `${site}/quote/${d.token}` }))
    }
  }
  if (on('approval')) {
    for (const a of agreements) {
      const o = orderById[a.order_id]
      if (a.status !== 'pending' || !o || o.profiles?.walk_in || (a.expires_at && Date.parse(a.expires_at) < nowMs)) continue
      const age = daysBetween(String(a.sent_at).slice(0, 10), today)
      if (age < cfg.approval_after_days) continue
      const client = { id: o.client_id, name: o.profiles?.full_name || 'Customer', phone: o.profiles?.phone || '' }, ord = { id: o.id, code: orderCode(o), title: pieceOf(o) }
      const what = a.kind === 'contract' ? 'contract' : a.kind === 'design' ? 'design' : 'quote'
      push(mk('approval', a.id, { priority: a.kind === 'contract' ? 2 : 3, title: `${client.name} has not ${a.kind === 'contract' ? 'signed the contract' : `approved the ${what}`}`, detail: `${ord.code} · sent ${age} day${age === 1 ? '' : 's'} ago`, client, order: ord, amount: null, due: null }, { name: firstName(client.name), what, order: ord.code, piece: ord.title, link: `${site}/dashboard/agreements/${a.id}` }))
    }
  }
  if (on('measure')) {
    for (const m of measureRequests) {
      if (m.status !== 'pending' || (m.expires_at && Date.parse(m.expires_at) < nowMs) || !m.profiles?.full_name) continue
      const age = daysBetween(String(m.created_at).slice(0, 10), today)
      if (age < cfg.measure_after_days) continue
      const o = orderById[m.order_id], client = { id: m.client_id, name: m.profiles.full_name, phone: m.profiles.phone || '' }, ord = o ? { id: o.id, code: orderCode(o), title: pieceOf(o) } : null
      push(mk('measure', m.id, { priority: 3, title: `${client.name} has not entered their measurements`, detail: `${ord ? `${ord.code} · ` : ''}link sent ${age} day${age === 1 ? '' : 's'} ago`, client, order: ord, amount: null, due: null }, { name: firstName(client.name), for_piece: ord ? ` for your ${ord.title}` : '', link: `${site}/measure/${m.token}` }))
    }
  }
  if (on('event')) {
    const measuredSet = new Set(measured)
    for (const o of orders) {
      if (!o.event_date || o.archived || ['completed', 'cancelled'].includes(o.status)) continue
      const tl = buildTimeline({ ...o, occasion: o.details?.occasion }, { today, config: timelineConfig, measurementsDone: measuredSet.has(o.client_id), depositPaid: Number(o.paid_ngn) > 0 })
      if (!tl || tl.started || !['tight', 'at_risk', 'impossible'].includes(tl.status)) continue // once production has started, a delay is the studio's to fix
      const start = tl.milestones.find((m) => m.key === 'start_by')
      const ask = tl.status === 'tight' ? `we need your deposit by ${nice(start.date)}.` : tl.status === 'at_risk' ? 'the normal timeline has passed, so let us talk today about rush production.' : 'please call us today so we can find the best option together.'
      const client = { id: o.client_id, name: o.profiles?.full_name || 'Customer', phone: o.profiles?.phone || '' }, ord = { id: o.id, code: orderCode(o), title: pieceOf(o) }
      push(mk('event', o.id, { priority: tl.status === 'tight' ? 2 : 1, title: `${client.name}’s ${o.event_name || 'event'} is ${tl.daysToEvent} days away and the booking window is ${tl.status === 'tight' ? 'closing' : 'closed'}`, detail: `${ord.code} · ${tl.headline}`, client, order: ord, amount: null, due: o.event_date }, { name: firstName(client.name), event: o.event_name || 'event', days: tl.daysToEvent, piece: ord.title, ask, link: `${site}/dashboard/orders/${o.id}` }))
    }
  }

  for (const b of bookings) {
    if (!['booked', 'confirmed'].includes(b.status) || String(b.date) < today) continue
    const client = { id: b.user_id || null, name: b.name || 'Customer', phone: b.phone || '' }
    const vars = { name: firstName(client.name), type: String(b.type || 'appointment').toLowerCase(), date: nice(b.date), time: b.slot }
    if (on('reschedule') && b.rescheduled_at && (nowMs - Date.parse(b.rescheduled_at)) / DAY <= 3) {
      push(mk('reschedule', `${b.id}:${b.rescheduled_at}`, { priority: 1, title: `${client.name} moved their ${vars.type}`, detail: `Now ${nice(b.date)} at ${b.slot}. Confirm it with them`, client, order: null, amount: null, due: b.date }, vars))
    }
    const d = daysBetween(today, b.date)
    if (on('fitting') && d >= 0 && d <= 1) {
      push(mk('fitting', `${b.id}:${b.date}`, { priority: d === 0 ? 1 : 2, title: `${vars.type[0].toUpperCase()}${vars.type.slice(1)} ${d === 0 ? 'today' : 'tomorrow'} at ${b.slot}`, detail: client.name, client, order: null, amount: null, due: b.date }, vars))
    }
  }

  if (on('birthday')) {
    const year = Number(today.slice(0, 4))
    for (const p of birthdays) {
      const [, m, d] = String(p.birthday).split('-')
      let when = `${year}-${m}-${d}`
      if (daysBetween(today, when) < 0) when = `${year + 1}-${m}-${d}`
      const n = daysBetween(today, when)
      if (n > 2) continue
      const client = { id: p.id, name: p.full_name || 'Customer', phone: p.phone || '' }
      push(mk('birthday', `${p.id}:${when.slice(0, 4)}`, { priority: n === 0 ? 2 : 3, title: n === 0 ? `It is ${client.name}’s birthday` : `${client.name}’s birthday is ${n === 1 ? 'tomorrow' : 'in 2 days'}`, detail: nice(when), client, order: null, amount: null, due: when }, { name: firstName(client.name) }))
    }
  }

  // Work out what has already been handled (marked sent, or snoozed).
  const latest = {}
  for (const l of log) { const k = `${l.kind}:${l.ref}`; if (!latest[k] || Date.parse(l.created_at) > Date.parse(latest[k].created_at)) latest[k] = l }
  for (const it of items) {
    const l = latest[it.id]
    let state = 'todo'
    if (l) {
      if (l.channel === 'snooze') state = l.snoozed_until && Date.parse(l.snoozed_until) > nowMs ? 'snoozed' : 'todo'
      else if ((nowMs - Date.parse(l.created_at)) / DAY < (COOLDOWN_DAYS[it.kind] ?? 3)) state = 'done'
    }
    it.state = state
    it.last = l && l.channel !== 'snooze' ? { at: l.created_at, channel: l.channel, by: l.sent_by_name || null, log_id: l.id } : null
    it.snoozed_until = state === 'snoozed' ? l.snoozed_until : null
    it.no_phone = !String(it.client.phone || '').replace(/\D/g, '')
  }
  const rank = { todo: 0, snoozed: 1, done: 2 }
  items.sort((a, b) => rank[a.state] - rank[b.state] || a.priority - b.priority || String(a.due || '9').localeCompare(String(b.due || '9')) || a.title.localeCompare(b.title))
  const counts = { todo: 0, done: 0, snoozed: 0, byKind: {} }
  for (const it of items) { counts[it.state]++; if (it.state === 'todo') counts.byKind[it.kind] = (counts.byKind[it.kind] || 0) + 1 }
  return { items, counts }
}
