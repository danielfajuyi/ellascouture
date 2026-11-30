import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Area, Btn, Card, Chip, Empty, Field, Loading, Msg, Page, Switch } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { api, uploadImage } from '../../lib/api'
import { naira } from '../../lib/format'

const blank = { name: '', slug: '', category: '', description: '', price_ngn: '', images: [], sizes: ['6', '8', '10', '12', '14'], custom_fit: true, in_stock: true, bom: [] }
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export default function Products() {
  const { can } = useAuth(), edits = can('products.edit'), toast = useToast(), [list, setList] = useState(null), [mats, setMats] = useState([]), [edit, setEdit] = useState(null), [busy, setBusy] = useState(false)
  const load = () => api('/admin/products').then(setList)
  useEffect(() => { load(); api('/admin/materials').then(setMats) }, [])
  const open = (p) => edits && setEdit(p ? { ...p, price_ngn: p.price_ngn ?? '', bom: (p.product_materials || []).map((b) => ({ material_id: b.material_id, qty: b.qty })), sizes: p.sizes || [] } : { ...blank })
  const upload = async (e) => { setBusy(true); try { const urls = []; for (const f of e.target.files) urls.push(await uploadImage(f)); setEdit((x) => ({ ...x, images: [...(x.images || []), ...urls] })) } catch (er) { setEdit((x) => ({ ...x, err: er.message })) } setBusy(false) }
  const save = async () => {
    setBusy(true)
    try {
      const body = { name: edit.name, slug: edit.slug || slugify(edit.name), category: edit.category, description: edit.description, price_ngn: Number(edit.price_ngn) || 0, images: edit.images, sizes: edit.sizes, custom_fit: edit.custom_fit, in_stock: edit.in_stock }
      const p = await api(edit.id ? `/admin/products/${edit.id}` : '/admin/products', { method: edit.id ? 'PATCH' : 'POST', body })
      await api(`/admin/products/${p.id || edit.id}/bom`, { method: 'PUT', body: { items: edit.bom } })
      toast('Product saved'); setEdit(null); load()
    } catch (e) { setEdit({ ...edit, err: e.message }) }
    setBusy(false)
  }
  const del = async () => { if (!confirm(`Delete ${edit.name}?`)) return; try { await api(`/admin/products/${edit.id}`, { method: 'DELETE' }); setEdit(null); load() } catch (e) { setEdit({ ...edit, err: e.message }) } }
  return (
    <Page kicker="Ready-to-wear catalogue" title="Products" sub="What customers see in the shop. Add a bill of materials so stock deducts automatically." actions={edits && <Btn variant="gold" icon="plus" onClick={() => open()}>Add product</Btn>}>
      {!list ? <Loading rows={2} h={220} /> : list.length === 0 ? <Empty icon="shirt" title="No products yet" text="Add your first piece to the shop." action={<Btn variant="gold" icon="plus" onClick={() => open()}>Add product</Btn>} /> : (
        <div className="g3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))' }}>{list.map((p) => (
          <Card key={p.id} pad={false} className={edits ? 'hover' : ''} onClick={() => open(p)}>
            <div className="cl-art" style={{ borderRadius: '20px 20px 0 0', aspectRatio: '4/4.4' }}>{p.images?.[0] ? <img src={p.images[0]} alt="" /> : <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--gold)' }}><Icon n="shirt" size={44} /></div>}</div>
            <div style={{ padding: 16 }}><div className="hs"><b className="sp ellip">{p.name}</b>{!p.in_stock && <Chip sm tone="t-rose">Sold out</Chip>}</div><div className="hs" style={{ marginTop: 4 }}><span className="mute sp">{p.category || 'Uncategorised'}</span><b className="num">{naira(p.price_ngn)}</b></div></div>
          </Card>))}</div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} wide title={edit?.id ? 'Edit product' : 'Add product'} foot={<>{edit?.id && <Btn variant="dng" onClick={del} style={{ marginRight: 'auto' }}>Delete</Btn>}<Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="gold" busy={busy} disabled={!edit?.name?.trim()} onClick={save}>Save product</Btn></>}>
        {edit && <div className="vs" style={{ '--g': '14px' }}>
          <Field label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, slug: edit.id ? edit.slug : slugify(e.target.value) })} />
          <div className="fgrid c2"><Field label="Category" value={edit.category || ''} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /><Field label="Price" inputMode="decimal" affix="₦" value={edit.price_ngn} onChange={(e) => setEdit({ ...edit, price_ngn: e.target.value.replace(/[^\d.]/g, '') })} /></div>
          <Area label="Description" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          <Field label="Sizes (comma separated)" value={(edit.sizes || []).join(', ')} onChange={(e) => setEdit({ ...edit, sizes: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
          <div className="opt"><span className="sp"><b>Available in custom fit</b><span>Customers can ask for tailoring to their measurements</span></span><Switch on={edit.custom_fit} onChange={(v) => setEdit({ ...edit, custom_fit: v })} /></div>
          <div className="opt"><span className="sp"><b>In stock</b><span>Turn off to show “sold out”</span></span><Switch on={edit.in_stock} onChange={(v) => setEdit({ ...edit, in_stock: v })} /></div>
          <div><div className="card-t" style={{ marginBottom: 8 }}>Photos</div><div className="mood">{(edit.images || []).map((u) => <div key={u}><img src={u} alt="" /><button className="bt ic sm" style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, background: 'rgba(0,0,0,.6)', color: '#fff', border: 0 }} onClick={() => setEdit({ ...edit, images: edit.images.filter((x) => x !== u) })}><Icon n="x" size={13} /></button></div>)}<label className="drop2" style={{ aspectRatio: '3/4', padding: 8 }}><Icon n="upload" /><span>{busy ? '…' : 'Add'}</span><input hidden type="file" accept="image/*" multiple onChange={upload} /></label></div></div>
          <div><div className="card-t" style={{ marginBottom: 8 }}>Bill of materials</div>{edit.bom.map((b, i) => <div className="hs" key={i} style={{ marginBottom: 8, alignItems: 'flex-start' }}><div className="sp fl sel"><select value={b.material_id} onChange={(e) => setEdit({ ...edit, bom: edit.bom.map((x, j) => (j === i ? { ...x, material_id: e.target.value } : x)) })}><option value="">Material…</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}</select><label>Material</label></div><div style={{ width: 90 }}><Field label="Qty" value={b.qty} onChange={(e) => setEdit({ ...edit, bom: edit.bom.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} /></div><Btn variant="ghost" size="sm" icon="trash" style={{ marginTop: 9 }} onClick={() => setEdit({ ...edit, bom: edit.bom.filter((_, j) => j !== i) })} /></div>)}<Btn size="sm" variant="soft" icon="plus" onClick={() => setEdit({ ...edit, bom: [...edit.bom, { material_id: '', qty: '' }] })}>Add material</Btn></div>
          <Msg>{edit.err}</Msg>
        </div>}
      </Sheet>
    </Page>
  )
}
