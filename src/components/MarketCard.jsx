import Link from 'next/link'
import { formatPrice } from '../data/products.js'
import WishButton from './WishButton.jsx'

// 로컬마켓 상품 카드. 생산자 이름을 함께 보여주고, 재고가 0이면 품절로 덮습니다.
// href가 없으면(생산자 센터 미리보기) 링크 없이 그립니다.
export default function MarketCard({ product, farmer, badge, soldOut = false, href = `/products/${product.id}` }) {
  const Media = href ? Link : 'div'
  const price = product.price > 0 ? formatPrice(product.price) : '가격'

  return (
    <article className="mk-card">
      <Media href={href} className="mk-card__media" tabIndex={href ? -1 : undefined} aria-hidden={href ? true : undefined}>
        {product.image && <img src={product.image} alt="" loading="lazy" />}
        {badge && <span className="mk-pill">{badge}</span>}
        {soldOut && <span className="mk-card__soldout">품절</span>}
      </Media>
      {/* 링크 안에 버튼을 넣을 수 없어서 사진 위에 따로 겹쳐 둡니다. 미리보기(href 없음)에는 달지 않습니다. */}
      {href && <WishButton productId={product.id} name={product.name} />}
      {farmer && href ? (
        <Link href={`/people/${farmer.id}`} className="mk-card__farmer">
          {farmer.name}
        </Link>
      ) : (
        <span className={`mk-card__farmer ${farmer ? '' : 'mk-card__farmer--plain'}`}>{farmer?.name ?? product.origin}</span>
      )}
      <h3>
        {href ? <Link href={href}>{product.name}</Link> : product.name} <span className="mk-card__unit">{product.unit}</span>
      </h3>
      <p className="mk-card__summary">{product.summary}</p>
      <p className="mk-card__price">{price}</p>
    </article>
  )
}
