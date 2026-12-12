import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Sheet'
import { Area, Banner, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, SearchBox, Select } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api, uploadImage } from '../../lib/api'

const KINDS = [['pattern', 'Pattern'], ['sketch', 'Sketch'], ['swatch', 'Swatch'], ['note', 'Note']]
const LABEL = Object.fromEntries(KINDS)
const blank = { title: '', kind: 'pattern', tags: '', fabric: '', notes: '', images: [] }

// The studio's memory: reusable patterns, sketches, swatches and notes, found by search or tag.
export default function Library() {
  const { can } = useAuth(), toast = useToast(), edit = can('library.edit')
  const [data, setData] = useState(null), [q, setQ] = useState(''), [kind, setKind] = useState(''), [tags, setTags] = useState([]), [arch, setArch] = useState(false), [err, setErr] = useState('')
  const [form, setForm] = useState(null), [busy, setBusy] = useState(false), [view, setView] = useState(null)
  const load = () => api(`/admin/library?q=${encodeURIComponent(q)}&kind=${kind}&tags=${encodeURIComponent(tags.join(','))}&archived=${arch ? 1 : 0}`).then((d) => { setData(d); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t) }, [q, kind, tags, arch])
  const toggle = (t) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))
  const save = async () => {
    setBusy(true); setErr('')
    try { const body = { ...form, tags: form.tags }; if (form.id) await api(`/admin/library/${form.id}`, { method: 'PATCH', body }); else await api('/admin/library', { method: 'POST', body }); toast('Saved to the library'); setForm(null); setView(null); load() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const upload = async (e) => { setBusy(true); try { const urls = await Promise.all([...e.target.files].map(uploadImage)); setForm((f) => ({ ...f, images: [...f.images, ...urls].slice(0, 12) })) } catch (x) { setErr(x.message) } setBusy(false); e.target.value = '' }
  const archive = async (it, archived) => { try { await api(`/admin/library/${it.id}`, { method: 'PATCH', body: { archived } }); toast(archived ? 'Archived' : 'Restored'); setView(null); load() } catch (e) { setErr(e.message) } }
  const open = (it) => setForm({ id: it.id, title: it.title, kind: it.kind, tags: (it.tags || []).join(', '), fabric: it.fabric || '', notes: it.notes || '', images: it.images || [] })
  return (
    <Page kicker="Studio" title="Pattern & design library" sub="Keep what you make so you never start from zero. Attach items to any order from its Design tab." actions={edit && <Btn variant="gold" icon="plus" onClick={() => setForm({ ...blank })}>Add to library</Btn>}>
      {err && !form && <Banner tone="rose" icon="alert" title="Couldn’t load the library.">{err}</Banner>}
      <div className="vs" style={{ '--g': '12px', marginBottom: 18 }}>
        <div className="hs wrapx" style={{ '--g': '10px' }}><div className="sp" style={{ minWidth: 200 }}><SearchBox value={q} onChange={setQ} placeholder="Search patterns, fabrics, notes…" /></div></div>
        <div className="hs wrapx" style={{ '--g': '8px' }}>
          {[['', 'All'], ...KINDS].map(([k, l]) => <button key={k} className={`pick ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
          <span className="sp" /><button className={`pick ${arch ? 'on' : ''}`} onClick={() => setArch(!arch)}>Archived</button>
        </div>
        {(data?.allTags || []).length > 0 && <div className="hs wrapx" style={{ '--g': '6px' }}>{data.allTags.slice(0, 24).map((t) => <button key={t} className={`pick ${tags.includes(t) ? 'on' : ''}`} onClick={() => toggle(t)}>#{t}</button>)}</div>}
      </div>
      {!data ? <Loading rows={2} h={180} /> : data.items.length === 0 ? <Empty icon="layers" title={q || kind || tags.length ? 'Nothing matches' : arch ? 'Nothing archived' : 'Your library is empty'} text="Save a finished order as a pattern from its Design tab, or add a swatch or note here." action={edit && !arch && <Btn variant="gold" icon="plus" onClick={() => setForm({ ...blank })}>Add the first item</Btn>} /> :
        <div className="lib-grid">{data.items.map((it) => (
          <Card key={it.id} className="lib-card hover" onClick={() => setView(it)}>
            <div className="lib-img">{it.images?.[0] ? <img src={it.images[0]} alt="" loading="lazy" /> : <Icon n="layers" size={32} />}</div>
            <div style={{ padding: 14 }}>
              <div className="hs"><b className="sp" style={{ fontSize: 15 }}>{it.title}</b><Chip sm tone="t-gold">{LABEL[it.kind]}</Chip></div>
              {it.fabric && <div className="mute" style={{ fontSize: 13, marginTop: 4 }}>{it.fabric}</div>}
              <div className="hs wrapx" style={{ '--g': '4px', marginTop: 8 }}>{(it.tags || []).slice(0, 4).map((t) => <span key={t} className="mute" style={{ fontSize: 12 }}>#{t}</span>)}</div>
            </div>
          </Card>))}</div>}

      <Modal open={!!view && !form} onClose={() => setView(null)} title={view?.title} sub={view ? `${LABEL[view.kind]}${view.fabric ? ` · ${view.fabric}` : ''}${view.created_by_name ? ` · added by ${view.created_by_name}` : ''}` : ''}
        foot={view && edit ? <><Btn variant="ghost" onClick={() => archive(view, !view.archived)}>{view.archived ? 'Restore' : 'Archive'}</Btn><Btn variant="pri" icon="edit" onClick={() => open(view)}>Edit</Btn></> : null}>
        {view && <div className="vs" style={{ '--g': '12px' }}>
          {(view.images || []).length > 0 && <div className="dsg-grid">{view.images.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" /></a>)}</div>}
          {view.notes && <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, margin: 0 }}>{view.notes}</p>}
          <div className="hs wrapx" style={{ '--g': '6px' }}>{(view.tags || []).map((t) => <Chip key={t} sm>#{t}</Chip>)}</div>
        </div>}
      </Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit item' : 'Add to the library'}
        foot={<><Btn variant="ghost" onClick={() => setForm(null)}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!form?.title.trim()} onClick={save}>Save</Btn></>}>
        {form && <div className="vs" style={{ '--g': '12px' }}>
          <Field label="Title" value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="g2" style={{ '--g': '12px' }}><Select label="Type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select><Field label="Fabric" value={form.fabric} onChange={(e) => setForm({ ...form, fabric: e.target.value })} /></div>
          <Field label="Tags (comma separated)" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} hint="mermaid, lace, bridal" />
          <Area label="Notes" rows={5} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} hint="Seam allowances, boning, supplier, what to do differently next time…" />
          <div><div className="hs wrapx" style={{ '--g': '8px' }}>{form.images.map((u) => <span key={u} style={{ position: 'relative' }}><img src={u} alt="" style={{ width: 64, height: 80, objectFit: 'cover', borderRadius: 8 }} /><button aria-label="Remove photo" onClick={() => setForm({ ...form, images: form.images.filter((x) => x !== u) })} style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 99, border: 0, background: 'var(--fg)', color: 'var(--card)', cursor: 'pointer' }}>×</button></span>)}
            <label className="bt ghost sm" style={{ cursor: 'pointer' }}><Icon n="upload" />Add photos<input type="file" accept="image/*" multiple hidden onChange={upload} /></label></div></div>
          <Msg>{err}</Msg>
        </div>}
      </Modal>
    </Page>
  )
}
