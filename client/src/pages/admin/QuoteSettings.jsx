import { useEffect, useState } from 'react'
import { Area, Banner, Btn, Card, Field, Loading, Msg, Switch } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'

const STAGES = ['Consultation', 'Fabric sourcing', 'Pattern drafting', 'Sewing', 'Fitting phase', 'Finishing', 'Ready']
const PLACEHOLDERS = ['business', 'client_name', 'order_code', 'items', 'total', 'deposit_line', 'event_date', 'cancellation_policy']

// name -> number rows that can be edited, added and removed
function Rows({ title, hint, obj = {}, onChange, prefix = '', suffix = '', step }) {
  const [draft, setDraft] = useState('')
  const entries = Object.entries(obj)
  return (
    <div>
      <b style={{ fontSize: 14 }}>{title}</b>{hint && <p className="mute" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>{hint}</p>}
      <div className="vs" style={{ '--g': '8px' }}>
        {entries.map(([k, v]) => <div key={k} className="hs" style={{ '--g': '8px' }}><span className="sp" style={{ fontSize: 14 }}>{k}</span><div style={{ width: 150 }}><Field label={`${prefix}${suffix}`.trim() || ' '} inputMode="decimal" value={v} step={step} onChange={(e) => onChange({ ...obj, [k]: e.target.value })} /></div><Btn size="sm" variant="ghost" aria-label={`Remove ${k}`} onClick={() => { const { [k]: _, ...rest } = obj; onChange(rest) }}>✕</Btn></div>)}
        <div className="hs" style={{ '--g': '8px' }}><div className="sp"><Field label="Add an option" value={draft} onChange={(e) => setDraft(e.target.value)} /></div><Btn size="sm" disabled={!draft.trim()} onClick={() => { onChange({ ...obj, [draft.trim()]: step < 1 ? 1 : 0 }); setDraft('') }}>Add</Btn></div>
      </div>
    </div>
  )
}
const Num = ({ label, v, set, hint }) => <Field label={label} hint={hint} inputMode="decimal" value={v ?? ''} onChange={(e) => set(e.target.value)} />

export default function QuoteSettings() {
  const toast = useToast()
  const [s, setS] = useState(null), [tpls, setTpls] = useState([]), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [edit, setEdit] = useState(null)
  const load = () => { api('/admin/settings').then(setS).catch((e) => setErr(e.message)); api('/admin/contract-templates').then(setTpls).catch(() => {}) }
  useEffect(load, [])
  const put = (sec) => async () => { setBusy(sec); setErr(''); try { const r = await api(`/admin/settings/${sec}`, { method: 'PUT', body: s[sec] }); setS((x) => ({ ...x, [sec]: r })); toast('Saved') } catch (e) { setErr(e.message) } setBusy('') }
  const up = (sec, k, v) => setS((x) => ({ ...x, [sec]: { ...x[sec], [k]: v } }))
  const saveTpl = async () => { setBusy('tpl'); setErr(''); try { if (edit.id) await api(`/admin/contract-templates/${edit.id}`, { method: 'PATCH', body: { name: edit.name, body: edit.body, is_default: edit.is_default } }); else await api('/admin/contract-templates', { method: 'POST', body: { name: edit.name, body: edit.body, is_default: edit.is_default } }); toast('Template saved'); setEdit(null); load() } catch (e) { setErr(e.message) } setBusy('') }
  const patchTpl = (t, body) => api(`/admin/contract-templates/${t.id}`, { method: 'PATCH', body }).then(load).catch((e) => setErr(e.message))
  if (!s) return err ? <Msg>{err}</Msg> : <Loading rows={3} h={140} />
  const e = s.estimator || {}, p = s.policy || {}, t = s.timeline || {}

  return (
    <div className="vs" style={{ '--g': '18px' }}>
      <Msg>{err}</Msg>
      <Card title="Price estimator" big action={<Btn variant="gold" busy={busy === 'estimator'} onClick={put('estimator')}>Save changes</Btn>}>
        <Banner tone="amber" icon="alert" title="The starting prices are placeholders.">Replace them with your real prices, tick “I have checked these prices”, then switch the estimator on. Customers see only a range, never this table.</Banner>
        <div className="vs" style={{ '--g': '16px', marginTop: 16 }}>
          <div className="opt"><span className="sp"><b>Show the estimator on the website</b><span>Off: the quote form still works, but without a price range.</span></span><Switch on={e.enabled} onChange={(v) => up('estimator', 'enabled', v)} label="Estimator on" /></div>
          <div className="opt"><span className="sp"><b>I have checked these prices</b><span>The estimator stays hidden until this is ticked.</span></span><Switch on={e.reviewed} onChange={(v) => up('estimator', 'reviewed', v)} label="Prices checked" /></div>
          <Rows title="Silhouettes: base price" obj={e.silhouettes} onChange={(v) => up('estimator', 'silhouettes', v)} prefix="₦" step={1000} />
          <Rows title="Fabrics: price multiplier" hint="1 = no change, 1.25 = 25% more." obj={e.fabrics} onChange={(v) => up('estimator', 'fabrics', v)} prefix="×" step={0.05} />
          <Rows title="Occasions: price multiplier" obj={e.occasions} onChange={(v) => up('estimator', 'occasions', v)} prefix="×" step={0.05} />
          <Rows title="Sleeves: extra cost" obj={e.sleeves} onChange={(v) => up('estimator', 'sleeves', v)} prefix="₦" step={1000} />
          <div>
            <b style={{ fontSize: 14 }}>Extras</b>
            <div className="vs" style={{ '--g': '8px', marginTop: 8 }}>
              {(e.addons || []).map((a, i) => <div key={i} className="hs" style={{ '--g': '8px' }}><div className="sp"><Field label="Name" value={a.label} onChange={(x) => up('estimator', 'addons', e.addons.map((y, j) => (j === i ? { ...y, label: x.target.value, key: x.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-') } : y)))} /></div><div style={{ width: 140 }}><Field label="₦" inputMode="numeric" value={a.price} onChange={(x) => up('estimator', 'addons', e.addons.map((y, j) => (j === i ? { ...y, price: x.target.value } : y)))} /></div><Btn size="sm" variant="ghost" onClick={() => up('estimator', 'addons', e.addons.filter((_, j) => j !== i))}>✕</Btn></div>)}
              <Btn size="sm" onClick={() => up('estimator', 'addons', [...(e.addons || []), { key: `extra-${(e.addons || []).length + 1}`, label: 'New extra', price: 0 }])}>Add an extra</Btn>
            </div>
          </div>
          <div className="g2" style={{ '--g': '12px' }}>
            <Num label="Range width ± %" v={e.spread_pct} set={(v) => up('estimator', 'spread_pct', v)} hint="12 shows mid price −12% to +12%" />
            <Num label="Rush surcharge %" v={e.rush_pct} set={(v) => up('estimator', 'rush_pct', v)} hint="When the date is too close for normal production" />
            <Num label="Extra pieces cost % of the first" v={e.extra_piece_pct} set={(v) => up('estimator', 'extra_piece_pct', v)} />
            <Num label="Round to nearest ₦" v={e.round_to} set={(v) => up('estimator', 'round_to', v)} />
            <Num label="Quotes stay valid (days)" v={e.valid_days} set={(v) => up('estimator', 'valid_days', v)} />
          </div>
        </div>
      </Card>

      <Card title="Deposit & cancellation policy" big action={<Btn variant="gold" busy={busy === 'policy'} onClick={put('policy')}>Save changes</Btn>}>
        <p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>These numbers are printed in every new contract <i>and</i> used to suggest a refund when an order is cancelled, so the two always agree.</p>
        <div className="g2" style={{ '--g': '12px' }}>
          <Num label="Deposit % to book" v={p.deposit_pct} set={(v) => up('policy', 'deposit_pct', v)} />
          <Num label="Full-refund window (hours)" v={p.cooling_off_hours} set={(v) => up('policy', 'cooling_off_hours', v)} hint="After signing, if work has not begun" />
          <Num label="Balance due (days before event)" v={p.balance_due_days_before_event} set={(v) => up('policy', 'balance_due_days_before_event', v)} />
        </div>
        <div className="opt" style={{ margin: '14px 0' }}><span className="sp"><b>Deposit is refundable</b><span>Off: the deposit is kept after the full-refund window.</span></span><Switch on={p.deposit_refundable} onChange={(v) => up('policy', 'deposit_refundable', v)} label="Deposit refundable" /></div>
        <b style={{ fontSize: 14 }}>If the customer cancels, refund this % of what they paid (beyond the deposit), by stage</b>
        <div className="g2" style={{ '--g': '10px', marginTop: 10 }}>{STAGES.map((st) => <Num key={st} label={st} v={p.by_stage?.[st]} set={(v) => up('policy', 'by_stage', { ...p.by_stage, [st]: v })} />)}</div>
      </Card>

      <Card title="Event timeline" big action={<Btn variant="gold" busy={busy === 'timeline'} onClick={put('timeline')}>Save changes</Btn>}>
        <p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>How long things take. The countdown works backwards from the customer’s event date using these.</p>
        <div className="g2" style={{ '--g': '12px' }}>
          <Num label="Making time, standard (days)" v={t.lead_days?.standard} set={(v) => up('timeline', 'lead_days', { ...t.lead_days, standard: v })} />
          <Num label="Making time, bridal (days)" v={t.lead_days?.Bridal} set={(v) => up('timeline', 'lead_days', { ...t.lead_days, Bridal: v })} />
          <Num label="Spare days before event, standard" v={t.buffer_days?.standard} set={(v) => up('timeline', 'buffer_days', { ...t.buffer_days, standard: v })} />
          <Num label="Spare days before event, bridal" v={t.buffer_days?.Bridal} set={(v) => up('timeline', 'buffer_days', { ...t.buffer_days, Bridal: v })} />
          <Num label="Alterations after final fitting (days)" v={t.alteration_days} set={(v) => up('timeline', 'alteration_days', v)} />
          <Num label="Days between first and final fitting" v={t.fitting_gap_days} set={(v) => up('timeline', 'fitting_gap_days', v)} />
          <Num label="Measurements needed (days before start)" v={t.measure_days_before_start} set={(v) => up('timeline', 'measure_days_before_start', v)} />
          <Num label="Fastest possible with rush (days)" v={t.rush_min_days} set={(v) => up('timeline', 'rush_min_days', v)} hint="Closer than this and we say it is too soon" />
        </div>
      </Card>

      <Card title="Contract templates" big action={!edit && <Btn variant="pri" icon="plus" onClick={() => setEdit({ name: '', body: '', is_default: !tpls.length })}>New template</Btn>}>
        <Banner tone="amber" icon="alert" title="Have a lawyer review the wording.">The starter contract is a sensible draft, not legal advice. Signed contracts keep the exact text that was sent, so editing a template never changes an agreement that already exists.</Banner>
        {edit ? (
          <div className="vs" style={{ '--g': '12px', marginTop: 16 }}>
            <Field label="Template name" value={edit.name} onChange={(x) => setEdit({ ...edit, name: x.target.value })} />
            <div className="mchips">{PLACEHOLDERS.map((v) => <span className="mchip" key={v}><b>{`{${v}}`}</b></span>)}</div>
            <Area label="Contract text" rows={16} value={edit.body} onChange={(x) => setEdit({ ...edit, body: x.target.value })} />
            <div className="hs" style={{ '--g': '8px' }}><Btn variant="gold" busy={busy === 'tpl'} disabled={!edit.name.trim() || !edit.body.trim()} onClick={saveTpl}>Save template</Btn><Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn></div>
          </div>
        ) : (
          <div className="vs" style={{ '--g': '10px', marginTop: 16 }}>{tpls.map((x) => (
            <div key={x.id} className="opt"><span className="sp"><b>{x.name}{x.is_default ? ' · default' : ''}{!x.active ? ' · retired' : ''}</b><span>Version {x.version}</span></span>
              <Btn size="sm" variant="ghost" onClick={() => setEdit({ id: x.id, name: x.name, body: x.body, is_default: x.is_default })}>Edit</Btn>
              {x.active && !x.is_default && <Btn size="sm" variant="ghost" onClick={() => patchTpl(x, { is_default: true })}>Make default</Btn>}
              {x.active && !x.is_default && <Btn size="sm" variant="ghost" onClick={() => patchTpl(x, { active: false })}>Retire</Btn>}
              {!x.active && <Btn size="sm" variant="ghost" onClick={() => patchTpl(x, { active: true })}>Restore</Btn>}
            </div>))}</div>
        )}
      </Card>
    </div>
  )
}
