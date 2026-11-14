import Link from 'next/link'
import { formatPrice } from '../data/products.js'
import CartAddButton from './CartAddButton.jsx'
import WishButton from './WishButton.jsx'

// 상품 목록·관련 상품 카드. 홈 카드(MarketCard)와 같은 모양: 사진 → 담기 → 산지 → 상품명 → 가격.
export default function ProductCard({ product }) {
  return (
    // 링크 안에 버튼을 넣을 수 없어서, 찜·담기 버튼은 카드 링크 바깥에 둡니다.
    <div className="product-card-wrap">
      <Link href={`/products/${product.id}`} className="product-card__media-link" tabIndex={-1} aria-hidden="true">
        {/* 생산자가 사진을 안 넣은 상품은 빈 칸(배경색)만 둡니다. */}
        <div className={`product-card__media ${product.image ? '' : 'product-card__media--empty'}`}>
          {product.image && <img src={product.image} alt="" loading="lazy" />}
        </div>
      </Link>
      <WishButton productId={product.id} name={product.name} />
      <CartAddButton product={product} soldOut={product.soldOut} />
      <Link href={`/products/${product.id}`} className="product-card">
        {product.origin && <span className="product-card__origin">{product.origin}</span>}
        <h3>
          {product.name} <span className="product-card__unit">{product.unit}</span>
        </h3>
        <p className="product-card__price">{formatPrice(product.price)}</p>
      </Link>
    </div>
  )
}
