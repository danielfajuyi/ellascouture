import { useEffect, useState } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import BodyMap from '../../components/ui/BodyMap'
import { Area, Btn, Field, Msg, Seg } from '../../components/ui/kit'
import { fieldLabel } from '../../lib/constants'
import { showVal, toCm } from '../../lib/measure'
import { useMeasureFields } from '../../lib/useMeasure'

// Take or edit a set of measurements. Type in inches or cm; we store centimetres.
export default function MeasureSheet({ open, onClose, initial, unit: u0, onSave, title = 'Take measurements' }) {
  const fields = useMeasureFields()
  const [unit, setUnit] = useState(u0), [vals, setVals] = useState({}), [note, setNote] = useState(''), [active, setActive] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => {
    if (!open) return
    setUnit(u0); setNote(initial?.note || ''); setErr(''); setActive(null)
    setVals(Object.fromEntries(fields.map((f) => [f.key, showVal(initial?.values?.[f.key], u0)])))
  }, [open])
  const changeUnit = (nu) => { // convert what is typed so nothing is lost
    setVals((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? '' : showVal(toCm(x, unit), nu)]))); setUnit(nu)
  }
  const cm = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, toCm(v, unit)]))
  const groups = [...new Set(fields.map((f) => f.group))]
  const save = async () => {
    const values = Object.fromEntries(Object.entries(cm).filter(([, v]) => v !== '' && Number(v) > 0))
    if (!Object.keys(values).length) return setErr('Enter at least one measurement.')
    setBusy(true); setErr('')
    try { await onSave({ values, note }); onClose() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <Sheet open={open} onClose={onClose} wide title={title} sub="Tap a point on the figure, or fill the list"
      foot={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant="gold" busy={busy} onClick={save}>Save measurements</Btn></>}>
      <div className="hs" style={{ marginBottom: 14 }}><Seg id="mu" value={unit} onChange={changeUnit} items={[['in', 'Inches'], ['cm', 'Centimetres']]} /></div>
      <div className="g2" style={{ alignItems: 'start' }}>
        <div className="card flat" style={{ padding: 10 }}><BodyMap values={cm} unit={unit} active={active} onSelect={(k) => { setActive(k); document.getElementById(`mf-${k}`)?.focus() }} fields={fields} /></div>
        <div className="vs" style={{ '--g': '16px' }}>
          {groups.map((g) => (
            <div key={g}><div className="card-t" style={{ marginBottom: 8 }}>{g}</div>
              <div className="fgrid c2">{fields.filter((f) => f.group === g).map((f) => <Field key={f.key} id={`mf-${f.key}`} label={`${fieldLabel(f)} (${unit})`} inputMode="decimal" value={vals[f.key] ?? ''} onFocus={() => setActive(f.key)} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value.replace(/[^\d.]/g, '') })} />)}</div>
            </div>
          ))}
          <Area label="Note (posture, preferences, fit…)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Msg>{err}</Msg>
        </div>
      </div>
    </Sheet>
  )
}
