import Icon from '../../components/ui/Icon'
import { Btn, Field } from '../../components/ui/kit'
import { naira } from '../../lib/format'

export const blankItem = () => ({ name: '', qty: 1, price: '', fabric: '', colour: '', notes: '' })
export const itemsTotal = (items) => items.reduce((s, i) => s + (Number(i.qty) || 1) * (Number(i.price) || 0), 0)

// Line items for an order: piece, qty, price, plus fabric / colour / notes.
export default function ItemsEditor({ items, onChange }) {
  const set = (i, k, v) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  return (
    <div className="items">
      {items.map((it, i) => (
        <div className="item" key={i}>
          <Field label="Piece / description" value={it.name} onChange={(e) => set(i, 'name', e.target.value)} />
          <Field label="Qty" inputMode="numeric" value={it.qty} onChange={(e) => set(i, 'qty', e.target.value.replace(/\D/g, ''))} />
          <Field className="price" label="Price" inputMode="decimal" value={it.price} onChange={(e) => set(i, 'price', e.target.value.replace(/[^\d.]/g, ''))} affix="₦" />
          <button type="button" className="bt ghost sm ic" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove item" style={{ marginTop: 9 }}><Icon n="trash" /></button>
          <div className="full fgrid c3"><Field label="Fabric" value={it.fabric} onChange={(e) => set(i, 'fabric', e.target.value)} /><Field label="Colour" value={it.colour} onChange={(e) => set(i, 'colour', e.target.value)} /><Field label="Notes" value={it.notes} onChange={(e) => set(i, 'notes', e.target.value)} /></div>
        </div>
      ))}
      <div className="hs"><Btn size="sm" variant="soft" icon="plus" onClick={() => onChange([...items, blankItem()])}>Add item</Btn><span className="sp" /><span className="mute">Total</span><b className="num" style={{ fontSize: 18 }}>{naira(itemsTotal(items))}</b></div>
    </div>
  )
}
