import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

export default function ProductCard({ product }) {
  return (
    <Link to={`/products/${product.id}`} className="product-card">
      <div className="product-card__visual" style={{ background: product.tone }}>
        <span>{product.emoji}</span>
      </div>
      <div className="product-card__body">
        <p className="product-card__origin">{product.origin}</p>
        <h3>{product.name}</h3>
        <p className="product-card__summary">{product.summary}</p>
        <p className="product-card__price">
          {formatPrice(product.price)} <small>/ {product.unit}</small>
        </p>
      </div>
    </Link>
  )
}
