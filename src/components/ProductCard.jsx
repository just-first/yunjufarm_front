import Link from 'next/link'
import { formatPrice } from '../data/products.js'
import WishButton from './WishButton.jsx'

export default function ProductCard({ product }) {
  return (
    // 링크 안에 버튼을 넣을 수 없어서, 찜 버튼은 카드 링크 바깥에 겹쳐 둡니다.
    <div className="product-card-wrap">
      <Link href={`/products/${product.id}`} className="product-card">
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
      <WishButton productId={product.id} name={product.name} />
    </div>
  )
}
