import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

export default function ProductCard({ product }) {
  return (
    <Link to={`/products/${product.id}`} className="product-card">
      <div className="product-card__media">
        <img src={product.image} alt={product.name} loading="lazy" />
        <span className="product-card__origin">{product.origin}</span>
      </div>
      <div className="product-card__body">
        <h3>{product.name}</h3>
        <p className="product-card__summary">{product.summary}</p>
        <p className="product-card__price">
          {formatPrice(product.price)} <small>/ {product.unit}</small>
        </p>
      </div>
    </Link>
  )
}
