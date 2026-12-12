import { useState } from 'react'
import Icon from './ui/Icon'
import { api, uploadImage } from '../lib/api'

// Photo of a receipt or supplier invoice. value = image URL (or ''), onChange(url).
export default function ReceiptField({ value, onChange, label = 'Receipt photo' }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const pick = async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); setErr(''); try { onChange(await uploadImage(f)) } catch (er) { setErr(er.message) } setBusy(false); e.target.value = '' }
  return (
    <div>
      {value ? (
        <div className="hs" style={{ '--g': '12px' }}>
          <a href={value} target="_blank" rel="noreferrer" style={{ width: 64, height: 64, borderRadius: 12, overflow: 'hidden', flex: 'none', background: 'var(--surface2)' }}><img src={value} alt="Receipt" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></a>
          <div className="sp"><b style={{ fontSize: 14 }}>Receipt attached</b><div className="mute" style={{ fontSize: 12.5 }}>Tap the photo to view it</div></div>
          <button type="button" className="bt ghost sm" onClick={() => onChange('')}><Icon n="x" />Remove</button>
        </div>
      ) : (
        <label className="drop2" style={{ padding: 16, gridAutoFlow: 'column', justifyContent: 'center' }}><Icon n={busy ? 'clock' : 'camera'} /><span style={{ fontSize: 14 }}><b>{busy ? 'Uploading…' : label}</b> <span>Take a photo or choose one</span></span><input hidden type="file" accept="image/*" capture="environment" onChange={pick} /></label>
      )}
      {err && <p className="mute" style={{ color: 'var(--t-rose)', fontSize: 13, marginTop: 6 }}>{err}</p>}
    </div>
  )
}
