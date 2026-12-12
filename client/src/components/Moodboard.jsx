import { useEffect, useRef, useState } from 'react'
import Icon from './ui/Icon'
import { Modal } from './ui/Sheet'
import { Btn, Field, Msg } from './ui/kit'
import { useAuth } from '../context/AuthContext'
import { api, uploadImage } from '../lib/api'
import { ago } from '../lib/format'

// A shared board: the customer and the studio pin inspiration to an order and talk about it.
// base: '' for the customer's dashboard, '/admin' for the studio. Same screen, same rules.
export default function Moodboard({ orderId, base = '', canManage = false }) {
  const { user } = useAuth()
  const [pins, setPins] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState(null), [text, setText] = useState(''), [note, setNote] = useState(''), [staged, setStaged] = useState(null)
  const file = useRef(null)
  const load = () => api(`${base}/orders/${orderId}/moodboard`).then((d) => { setPins(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [orderId])
  const cur = pins?.find((p) => p.id === open)
  const upload = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); setErr(''); try { setStaged(await uploadImage(f)) } catch (x) { setErr(x.message || 'That upload did not work.') } setBusy(false) }
  const pin = async () => { setBusy(true); try { await api(`${base}/orders/${orderId}/moodboard/pins`, { method: 'POST', body: { image_url: staged, note } }); setStaged(null); setNote(''); await load() } catch (x) { setErr(x.message) } setBusy(false) }
  const remove = async (p) => { if (!confirm('Remove this pin?')) return; try { await api(`${base}/mood-pins/${p.id}`, { method: 'DELETE' }); setOpen(null); load() } catch (x) { setErr(x.message) } }
  const comment = async () => { if (!text.trim()) return; try { await api(`${base}/mood-pins/${open}/comments`, { method: 'POST', body: { body: text } }); setText(''); load() } catch (x) { setErr(x.message) } }
  return (
    <div>
      <Msg>{err}</Msg>
      {pins && pins.length === 0 && !staged && <p className="mute" style={{ fontSize: 14, margin: '0 0 12px' }}>Pin photos of looks, fabrics and details you love. {base ? 'The customer can add and comment too.' : 'Your designer will comment on them.'}</p>}
      <div className="mood-grid">
        {(pins || []).map((p) => (
          <button key={p.id} className="mood-pin" onClick={() => setOpen(p.id)} aria-label={`Open pin${p.note ? `: ${p.note}` : ''}`}>
            <img src={p.image_url} alt={p.note || 'Pinned inspiration'} loading="lazy" />
            {p.comments.length > 0 && <span className="mood-c"><Icon n="msg" size={12} /> {p.comments.length}</span>}
            {p.author_role === 'staff' && <span className="mood-s">Studio</span>}
          </button>
        ))}
        <button className="mood-add" onClick={() => file.current?.click()} disabled={busy}><Icon n="plus" size={22} /><span>{busy ? 'Uploading…' : 'Add a photo'}</span></button>
        <input ref={file} type="file" accept="image/*" hidden onChange={upload} />
      </div>
      <Modal open={!!staged} onClose={() => setStaged(null)} title="Pin this photo" foot={<><Btn variant="ghost" onClick={() => setStaged(null)}>Cancel</Btn><Btn variant="gold" busy={busy} onClick={pin}>Pin it</Btn></>}>
        {staged && <div className="vs" style={{ '--g': '12px' }}><img src={staged} alt="" style={{ width: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 12, background: 'var(--surface2)' }} /><Field label="What do you like about it? (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} hint="The neckline, the colour…" /></div>}
      </Modal>
      <Modal open={!!cur} onClose={() => setOpen(null)} title={cur?.note || 'Pinned photo'} sub={cur ? `${cur.author_name || 'Someone'} · ${ago(cur.created_at)}` : ''}
        foot={cur && (cur.author_id === user?.id || canManage) ? <Btn variant="ghost" icon="trash" onClick={() => remove(cur)}>Remove pin</Btn> : null}>
        {cur && <div className="vs" style={{ '--g': '14px' }}>
          <img src={cur.image_url} alt={cur.note || 'Pinned inspiration'} style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 12, background: 'var(--surface2)' }} />
          <div className="vs" style={{ '--g': '10px' }}>
            {cur.comments.length === 0 && <p className="mute" style={{ fontSize: 14 }}>No comments yet.</p>}
            {cur.comments.map((c) => <div key={c.id} className={`mood-cm ${c.author_role}`}><b>{c.author_name || 'Someone'}{c.author_role === 'staff' ? ' · Studio' : ''}</b> <span className="mute" style={{ fontSize: 12 }}>{ago(c.created_at)}</span><p style={{ margin: '2px 0 0' }}>{c.body}</p></div>)}
          </div>
          <div className="hs" style={{ '--g': '8px' }}><input className="mood-in" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && comment()} placeholder="Add a comment…" /><Btn variant="gold" disabled={!text.trim()} onClick={comment}>Send</Btn></div>
        </div>}
      </Modal>
    </div>
  )
}
