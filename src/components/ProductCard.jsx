import Link from 'next/link'
import { formatPrice } from '../data/products.js'
import WishButton from './WishButton.jsx'

export default function ProductCard({ product }) {
  return (
    // 링크 안에 버튼을 넣을 수 없어서, 찜 버튼은 카드 링크 바깥에 겹쳐 둡니다.
    <div className="product-card-wrap">
      <Link href={`/products/${product.id}`} className="product-card">
        {/* 생산자가 사진을 안 넣은 상품은 빈 칸(배경색)만 둡니다. */}
        <div className={`product-card__media ${product.image ? '' : 'product-card__media--empty'}`}>
          {product.image && <img src={product.image} alt={product.name} loading="lazy" />}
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
