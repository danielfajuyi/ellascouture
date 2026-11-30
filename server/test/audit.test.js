import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { makeAuditTrail } from '../src/lib/auditMiddleware.js'
import { redact } from '../src/lib/auditCore.js'

// A real HTTP server (no Express needed) with the audit middleware in front of a tiny handler.
async function serve({ status = 200, snapshotRow = null, writeDelay = 40, failWrite = false } = {}) {
  const writes = [], events = []
  const write = async (e) => { await new Promise((r) => setTimeout(r, writeDelay)); if (failWrite) throw new Error('db down'); writes.push(e); events.push('write-done') }
  const trail = makeAuditTrail({ write, snapshot: async () => snapshotRow })
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      req.body = raw ? JSON.parse(raw) : {}; req.profile = { id: 'u1', full_name: 'Ella', staff: 'owner' }; req.ip = '1.2.3.4'
      const [path] = req.url.split('?'); req.path = path
      trail(req, res, () => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true })) })
    })
  })
  await new Promise((r) => server.listen(0, r))
  const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); events.push('client-got-response'); return r }
  return { writes, events, call, close: () => { server.closeAllConnections?.(); server.close() } }
}

test('the entry is saved BEFORE the client gets its response (so a serverless freeze cannot lose it)', async () => {
  const s = await serve({ writeDelay: 80 })
  await s.call('PATCH', '/orders/abc', { stage: 'Sewing' })
  assert.deepEqual(s.events, ['write-done', 'client-got-response']); s.close()
})
test('records who, what, the summary, previous values and new values', async () => {
  const s = await serve({ snapshotRow: { order_no: 3, stage: 'Consultation', status: 'quoted' } })
  await s.call('PATCH', '/orders/abc', { stage: 'Sewing' })
  const w = s.writes[0]
  assert.equal(w.actor.full_name, 'Ella'); assert.equal(w.action, 'PATCH /orders/:id'); assert.equal(w.entity, 'orders'); assert.equal(w.entityId, 'abc'); assert.equal(w.ip, '1.2.3.4')
  assert.equal(w.summary, 'Updated order ORD-0003: stage'); assert.deepEqual(w.before, { stage: 'Consultation' }); assert.deepEqual(w.after, { stage: 'Sewing' }); s.close()
})
test('passwords, tokens and codes never reach the log', async () => {
  const s = await serve()
  await s.call('POST', '/staff', { full_name: 'Sade', email: 's@x.com', staff_role: 'tailor', password: 'hunter2-hunter2' })
  const text = JSON.stringify(s.writes[0]); assert.ok(!text.includes('hunter2')); assert.ok(text.includes('Sade')); s.close()
  assert.equal(redact({ temp_password: 'x', backup_codes: ['a'], mfa_token: 't', ADMIN_INVITE_CODE: 'z' }).temp_password, '••••')
})
test('failed requests (4xx/5xx) and plain reads are not logged as changes', async () => {
  const bad = await serve({ status: 400 }); await bad.call('POST', '/orders', { client_id: 'x' }); assert.equal(bad.writes.length, 0); bad.close()
  const ok = await serve(); await ok.call('GET', '/orders'); assert.equal(ok.writes.length, 0); ok.close()
})
test('deleting keeps a copy of what was deleted', async () => {
  const s = await serve({ snapshotRow: { name: 'French lace', stock: 4 } })
  await s.call('DELETE', '/materials/m1'); assert.deepEqual(s.writes[0].before, { name: 'French lace', stock: 4 }); assert.equal(s.writes[0].summary, 'Deleted material French lace'); s.close()
})
test('if the log database is down the real action still succeeds', async () => {
  const s = await serve({ failWrite: true }); const r = await s.call('PATCH', '/orders/abc', { stage: 'Sewing' })
  assert.equal(r.status, 200); s.close()
})
test('follow-up notes and security routes are not double-logged', async () => {
  const s = await serve(); await s.call('POST', '/followups/log', { kind: 'balance' }); await s.call('POST', '/security/mfa/confirm', { code: '123456' }); assert.equal(s.writes.length, 0); s.close()
})

test('creating something (no previous row) is logged too', async () => {
  const s = await serve(); await s.call('POST', '/orders', { client_id: 'c1', type: 'custom' })
  assert.equal(s.writes.length, 1); assert.equal(s.writes[0].summary, 'Created order'); assert.equal(s.writes[0].before, null); s.close()
  const c = await serve(); await c.call('POST', '/clients', { full_name: 'Amaka Okonkwo' }); assert.equal(c.writes[0].summary, 'Created customer Amaka Okonkwo'); c.close()
})
