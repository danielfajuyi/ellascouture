import { Link } from 'react-router-dom'
import Media from './Media'
import { useCurrency } from '../context/CurrencyContext'

export default function ProductCard({ product, tone = 0 }) {
  const { format } = useCurrency()
  return (
    <Link to={`/shop/${product.slug}`} className="pcard" data-cursor="View">
      <Media src={product.images?.[0]} alt={product.name} ratio="3/4.2" tone={tone} label={product.category || 'Photo'} />
      <div className="pinfo"><span>{product.name}</span><span>{format(product.price_ngn)}</span></div>
      {product.custom_fit && <small className="kicker">Custom fit available</small>}
    </Link>
  )
}
