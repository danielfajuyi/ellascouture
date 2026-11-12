import { useEffect, useState } from 'react'
import { api, uploadImage } from '../../lib/api'
import { naira } from '../../lib/format'
import { Page, Badge, Modal, Fld } from '../../components/admin/Ui'

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

function Form({ product, mats, onDone }) {
  const isNew = !product.id
  const [f, setF] = useState({
    name: product.name || '', slug: product.slug || '', category: product.category || '', description: product.description || '',
    price_ngn: product.price_ngn || '', sizes: (product.sizes || ['XS', 'S', 'M', 'L', 'XL']).join(', '),
    custom_fit: !!product.custom_fit, in_stock: product.in_stock ?? true, images: product.images || [],
  })
  const [bom, setBom] = useState((product.product_materials || []).map((b) => ({ material_id: b.material_id, qty: b.qty })))
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function upload(e) {
    setBusy(true); setErr('')
    try { const urls = await Promise.all([...e.target.files].map(uploadImage)); setF((s) => ({ ...s, images: [...s.images, ...urls] })) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  async function save() {
    setBusy(true); setErr('')
    try {
      const body = { ...f, slug: f.slug || slugify(f.name), price_ngn: Number(f.price_ngn), sizes: f.sizes.split(',').map((s) => s.trim()).filter(Boolean) }
      const saved = isNew ? await api('/admin/products', { method: 'POST', body }) : await api(`/admin/products/${product.id}`, { method: 'PATCH', body })
      await api(`/admin/products/${saved.id}/bom`, { method: 'PUT', body: { items: bom } })
      onDone()
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="row" style={{ gap: 20 }}>
        <Fld label="Name"><input value={f.name} onChange={set('name')} /></Fld>
        <Fld label="Category"><input value={f.category} onChange={set('category')} placeholder="Gowns, Dresses…" /></Fld>
        <Fld label="Price (NGN)"><input inputMode="decimal" value={f.price_ngn} onChange={set('price_ngn')} /></Fld>
        <Fld label="Sizes (comma separated)"><input value={f.sizes} onChange={set('sizes')} /></Fld>
      </div>
      {isNew && <Fld label="Slug (web address)"><input value={f.slug} onChange={set('slug')} placeholder={slugify(f.name) || 'auto'} /></Fld>}
      <Fld label="Description"><textarea value={f.description} onChange={set('description')} /></Fld>
      <div className="row" style={{ gap: 28 }}>
        <label className="row" style={{ gap: 10 }}><input type="checkbox" checked={f.custom_fit} onChange={(e) => setF({ ...f, custom_fit: e.target.checked })} /> Custom fit available</label>
        <label className="row" style={{ gap: 10 }}><input type="checkbox" checked={f.in_stock} onChange={(e) => setF({ ...f, in_stock: e.target.checked })} /> In stock</label>
      </div>
      <div>
        <p className="kicker" style={{ marginBottom: 10 }}>Photos</p>
        <div className="thumbs" style={{ marginTop: 0, marginBottom: 12 }}>{f.images.map((u) => <div key={u}><img src={u} alt="" /><button className="pill" style={{ marginTop: 6 }} onClick={() => setF({ ...f, images: f.images.filter((x) => x !== u) })}>Remove</button></div>)}</div>
        <label className="btn" style={{ cursor: 'pointer' }}>Upload photos<input type="file" hidden multiple accept="image/*" onChange={upload} /></label>
      </div>
      <div>
        <p className="kicker" style={{ marginBottom: 10 }}>Bill of materials (per piece, used for automatic deduction)</p>
        {bom.map((b, i) => (
          <div className="row" style={{ gap: 12, flexWrap: 'nowrap', marginBottom: 8 }} key={i}>
            <select value={b.material_id} onChange={(e) => setBom(bom.map((x, j) => (j === i ? { ...x, material_id: e.target.value } : x)))}><option value="">Material…</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}</select>
            <input style={{ width: 90 }} placeholder="Qty" inputMode="decimal" value={b.qty} onChange={(e) => setBom(bom.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
            <button className="pill" onClick={() => setBom(bom.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button className="pill" onClick={() => setBom([...bom, { material_id: '', qty: '' }])}>+ Material</button>
      </div>
      {err && <p className="err">{err}</p>}
      <div><button className="btn solid" disabled={busy || !f.name || !f.price_ngn} onClick={save}>{busy ? 'Saving…' : 'Save product'}</button></div>
    </div>
  )
}

export default function Products() {
  const [list, setList] = useState([]); const [mats, setMats] = useState([]); const [edit, setEdit] = useState(null); const [err, setErr] = useState('')
  const load = () => Promise.all([api('/admin/products'), api('/admin/materials')]).then(([p, m]) => { setList(p); setMats(m) }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const del = async (p) => { if (!confirm(`Delete “${p.name}”?`)) return; setErr(''); try { await api(`/admin/products/${p.id}`, { method: 'DELETE' }); load() } catch (e) { setErr(e.message) } }
  return (
    <Page kicker="Shop catalog" title="Products" actions={<button className="btn solid" onClick={() => setEdit({})}>Add product</button>}>
      {err && <p className="err">{err}</p>}
      <div className="scroll-x"><table className="tbl">
        <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Custom fit</th><th>Materials</th><th></th></tr></thead>
        <tbody>{list.map((p) => (
          <tr key={p.id}><td>{p.name}</td><td>{p.category}</td><td>{naira(p.price_ngn)}</td><td><Badge s={p.in_stock ? 'ok' : 'low'}>{p.in_stock ? 'In stock' : 'Out'}</Badge></td><td>{p.custom_fit ? 'Yes' : '—'}</td><td>{p.product_materials?.length || 0}</td>
            <td><div className="row" style={{ gap: 8 }}><button className="pill" onClick={() => setEdit(p)}>Edit</button><button className="pill" onClick={() => del(p)}>Delete</button></div></td></tr>
        ))}</tbody>
      </table></div>
      {list.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No products yet.</p>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit product' : 'New product'}>
        {edit && <Form key={edit.id || 'new'} product={edit} mats={mats} onDone={() => { setEdit(null); load() }} />}
      </Modal>
    </Page>
  )
}
