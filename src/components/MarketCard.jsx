import Link from 'next/link'
import { formatPrice } from '../data/products.js'
import { currentMonth, isInSeason } from '../data/season.js'
import CartAddButton from './CartAddButton.jsx'
import WishButton from './WishButton.jsx'

// 상품 카드(홈·상품 목록·관련 상품·찜·농부 상점 공용): 사진 → 판매자 → 상품명(두 줄) → 가격 · 담기.
// 상품명 링크가 카드 전체를 덮어서 빈 곳을 눌러도 상품으로 갑니다. (찜·담기·판매자 링크는 그 위에 있어 따로 눌림)
// 재고가 0이면 품절로 덮고, 이번 달이 수확 시기면 사진 왼쪽 위에 '제철'을 붙입니다.
// href가 없으면(생산자 센터 미리보기) 링크·버튼 없이 그립니다.
export default function MarketCard({ product, farmer, badge, soldOut = false, href = `/products/${product.id}` }) {
  const Media = href ? Link : 'div'
  const seasonal = product.season && product.season !== '연중' && isInSeason({ season: product.season }, currentMonth())
  const label = badge ?? (seasonal ? '제철' : null)

  return (
    <article className="mk-card">
      <Media href={href} className="mk-card__media" tabIndex={href ? -1 : undefined} aria-hidden={href ? true : undefined}>
        {product.image && <img src={product.image} alt="" loading="lazy" />}
        {label && <span className="mk-card__badge">{label}</span>}
        {/* 품절은 사진을 흐리게만 하고, 글자는 아래 버튼에 한 번만 씁니다. */}
        {soldOut && <span className="mk-card__soldout" aria-hidden="true" />}
      </Media>
      {/* 링크 안에 버튼을 넣을 수 없어서 사진 위에 따로 겹쳐 둡니다. 미리보기(href 없음)에는 달지 않습니다. */}
      {href && <WishButton productId={product.id} name={product.name} />}
      {href && <CartAddButton product={product} soldOut={soldOut} />}
      {farmer && href ? (
        <Link href={`/people/${farmer.id}`} className="mk-card__farmer">
          {farmer.name}
        </Link>
      ) : (
        <span className="mk-card__farmer">{farmer?.name ?? product.origin}</span>
      )}
      <h3>
        {href ? <Link href={href}>{product.name}</Link> : product.name} <span className="mk-card__unit">{product.unit}</span>
      </h3>
      <p className="mk-card__price">{product.price > 0 ? formatPrice(product.price) : '가격'}</p>
      {/* 상품 목록에서만 stats가 옵니다(후기 수·별점). 후기가 있을 때만 별점을 보입니다. */}
      {product.stats?.reviews > 0 && (
        <p className="mk-card__rating" aria-label={`별점 ${product.stats.rating}점, 후기 ${product.stats.reviews}개`}>
          <span aria-hidden="true">★</span> {product.stats.rating.toFixed(1)} <span>({product.stats.reviews})</span>
        </p>
      )}
    </article>
  )
}
