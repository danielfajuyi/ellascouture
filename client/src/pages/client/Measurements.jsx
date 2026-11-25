import { useEffect, useState } from 'react'
import BodyMap from '../../components/ui/BodyMap'
import Icon from '../../components/ui/Icon'
import { Btn, Card, Chip, Empty, Loading, Page, Seg } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api, uploadImage } from '../../lib/api'
import { fieldLabel } from '../../lib/constants'
import { ago, fmtDate } from '../../lib/format'
import { diff, filled, showVal } from '../../lib/measure'
import { useMeasureFields, useUnit } from '../../lib/useMeasure'
import MeasureSheet from '../admin/MeasureSheet'

export default function Measurements() {
  const toast = useToast(), [list, setList] = useState(null), [unit, setUnit] = useUnit(), fields = useMeasureFields()
  const [sel, setSel] = useState(null), [active, setActive] = useState(null), [sheet, setSheet] = useState(null)
  const load = () => api('/measurements').then(setList).catch(() => setList([]))
  useEffect(() => { load() }, [])
  if (!list) return <Page><Loading rows={2} h={300} /></Page>
  const cur = list.find((m) => m.id === sel) || list[0]
  const prev = cur && list[list.findIndex((x) => x.id === cur.id) + 1]
  const d = cur ? diff(cur.values, prev?.values) : {}
  const save = async ({ values, note }, ex) => { if (ex) await api(`/measurements/${ex.id}`, { method: 'PATCH', body: { values, note } }); else await api('/measurements', { method: 'POST', body: { name: `My measurements · ${new Date().toLocaleDateString()}`, values, note } }); toast('Measurements saved'); setSel(null); load() }
  const photo = async (e) => { try { const urls = []; for (const f of e.target.files) urls.push(await uploadImage(f)); await api(`/measurements/${cur.id}`, { method: 'PATCH', body: { photos: [...(cur.photos || []), ...urls] } }); toast('Inspiration saved'); load() } catch (er) { toast(er.message, { tone: 'rose' }) } }
  const rmPhoto = async (u) => { await api(`/measurements/${cur.id}`, { method: 'PATCH', body: { photos: cur.photos.filter((x) => x !== u) } }); load() }
  return (
    <Page kicker="Made to fit you" title="My measurements" sub="Your atelier keeps every version, so the next piece starts exactly where the last one ended." actions={<><Seg id="cmu" value={unit} onChange={setUnit} items={[['in', 'Inches'], ['cm', 'cm']]} /><Btn variant="gold" icon="ruler" onClick={() => setSheet({ initial: cur })}>{cur ? 'Update' : 'Add measurements'}</Btn></>}>
      {!cur ? <Empty icon="ruler" title="No measurements yet" text="Add your own with a tape measure, or we’ll take them at your first fitting." action={<Btn variant="gold" icon="ruler" onClick={() => setSheet({})}>Add my measurements</Btn>} /> : (
        <div className="g2" style={{ alignItems: 'start' }}>
          <Card title={`Taken ${fmtDate(cur.created_at.slice(0, 10))}${cur.taken_by ? ` · ${cur.taken_by}` : ''}`}><BodyMap values={cur.values} unit={unit} active={active} onSelect={(k) => setActive(k === active ? null : k)} fields={fields} />{active && <p className="tc" style={{ marginTop: 10 }}><b>{fieldLabel(fields.find((f) => f.key === active) || { key: active })}</b>: {showVal(cur.values[active], unit) || 'not recorded'} {unit}</p>}</Card>
          <div className="vs" style={{ '--g': '16px' }}>
            <Card title="This set" big>
              <div className="mchips">{filled(cur.values).map(([k, v]) => <span key={k} className={`mchip ${d[k] > 0 ? 'up' : d[k] < 0 ? 'dn' : ''}`}><span>{k}</span><b>{showVal(v, unit)} {unit}</b>{d[k] ? <em style={{ '--c': d[k] > 0 ? 'var(--t-sage)' : 'var(--t-amber)' }}>{d[k] > 0 ? '+' : ''}{Math.round(d[k] / (unit === 'in' ? 2.54 : 1) * 10) / 10}</em> : null}</span>)}</div>
              {cur.note && <p className="mute" style={{ marginTop: 12 }}>“{cur.note}”</p>}
            </Card>
            <Card title="Inspiration" big action={<label className="link" style={{ cursor: 'pointer' }}>+ Add<input hidden multiple type="file" accept="image/*" onChange={photo} /></label>}>
              {cur.photos?.length ? <div className="mood">{cur.photos.map((u) => <div key={u}><img src={u} alt="" /><button className="bt ic sm" style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, background: 'rgba(0,0,0,.6)', color: '#fff', border: 0 }} onClick={() => rmPhoto(u)} aria-label="Remove"><Icon n="x" size={13} /></button></div>)}</div> : <p className="mute">Save outfit inspiration with your profile, and your designer will see it.</p>}
            </Card>
            {list.length > 1 && <Card title="History" big>{list.map((m, i) => <div key={m.id} className="li click" onClick={() => setSel(m.id)}><div className="t"><b>{fmtDate(m.created_at.slice(0, 10))}</b><span>{ago(m.created_at)}{m.taken_by ? ` · ${m.taken_by}` : ''}</span></div>{i === 0 && <Chip sm tone="t-sage">Current</Chip>}{m.id === cur.id && <Icon n="check" size={16} />}</div>)}</Card>}
          </div>
        </div>
      )}
      <MeasureSheet open={!!sheet} onClose={() => setSheet(null)} unit={unit} initial={sheet?.initial} title={sheet?.initial ? 'Update my measurements' : 'Add my measurements'} onSave={(v) => save(v, null)} />
    </Page>
  )
}
