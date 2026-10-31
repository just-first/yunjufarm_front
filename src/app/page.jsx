import Link from 'next/link'
import { products } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import { farmers } from '@/data/farmers.js'
import { currentMonth, isInSeason, todayIndex } from '@/data/season.js'
import { dishPhotoOf, recipesOf } from '@/data/recipes.js'
import HeroSlider from '@/components/HeroSlider.jsx'
import { CONCENTRATE_DESC, concentrates } from '@/data/concentrates.js'
import { JUICE_DESC, juices } from '@/data/juices.js'
import { formatPrice } from '@/data/products.js'
import MarketCard from '@/components/MarketCard.jsx'
import WishButton from '@/components/WishButton.jsx'
import './market.css'

// 이달의 제철상품이 달이 바뀌면 갱신되도록 한 시간마다 다시 그립니다.
export const revalidate = 3600

const farmerOf = (productId) => farmers.find((f) => f.crops.includes(productId)) ?? null

// 윤주가 직접 만드는 가공품(농축액·과일즙) 카드. whiteBg는 흰 배경 제품 사진이 잘리지 않게 전체를 보여줍니다.
function YunjuCard({ item, whiteBg = false }) {
  return (
    <article className="mk-card">
      <Link
        href={`/products/${item.id}`}
        className={`mk-card__media ${whiteBg ? 'mk-card__media--product' : ''}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        <img src={item.image} alt="" loading="lazy" />
      </Link>
      <WishButton productId={item.id} name={item.name} />
      <span className="mk-card__farmer">윤주(주)농업회사법인</span>
      <h3>
        <Link href={`/products/${item.id}`}>{item.name}</Link>
      </h3>
      <p className="mk-card__summary">{item.summary}</p>
      <p className="mk-card__price">
        {formatPrice(item.price)} <span className="mk-card__unit">/ {item.unit}</span>
      </p>
    </article>
  )
}

// 큰 화면 3장: 소개 / 오늘의 추천 상품 / 오늘의 추천 레시피.
// 추천 상품은 이달의 제철상품 안에서 날짜마다 돌아가며 고릅니다.
// 레시피는 완성 요리 사진이 있는 요리만 고릅니다. 제철 재료 요리를 먼저 찾고, 없으면 다른 재료 요리에서 고릅니다.
// 사진 있는 요리가 하나도 없으면 레시피 장은 빼고 2장만 보여줍니다.
function heroSlides(seasonal) {
  const slides = [{ kind: 'intro' }]
  const day = todayIndex()
  const sellerOf = (p) => farmerOf(p.id)?.name ?? p.origin

  if (seasonal.length > 0) {
    const pick = seasonal[day % seasonal.length]
    slides.push({ kind: 'pick', product: pick, seller: sellerOf(pick), price: formatPrice(pick.price) })
  }

  const dishesWithPhoto = (list) =>
    list.flatMap((product) => recipesOf(product).filter(dishPhotoOf).map((dish) => ({ product, dish })))
  const inSeason = dishesWithPhoto(seasonal)
  const pool = inSeason.length > 0 ? inSeason : dishesWithPhoto(products)
  if (pool.length > 0) {
    const { product, dish } = pool[day % pool.length]
    slides.push({ kind: 'recipe', product, seller: sellerOf(product), dish, photo: dishPhotoOf(dish) })
  }
  return slides
}

export default function HomePage() {
  const month = currentMonth()
  const seasonal = products.filter((p) => isInSeason(p, month))

  return (
    <div className="mk">
      <section className="mk-hero mk-wrap">
        <h1 className="sr-only">윤주(주)농업회사법인 로컬마켓</h1>
        <HeroSlider slides={heroSlides(seasonal)} />
      </section>

      <section id="season" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <p className="mk-head__eyebrow">SEASONAL PICK</p>
            <h2>이달의 제철상품</h2>
            <p className="mk-head__desc">{month}월에 가장 맛있는 농산물이에요.</p>
          </div>
          <Link href="/products" className="mk-more">
            전체 보기 →
          </Link>
        </div>
        {seasonal.length > 0 ? (
          <div className="mk-grid">
            {seasonal.map((p) => (
              <MarketCard
                key={p.id}
                product={p}
                farmer={farmerOf(p.id)}
                badge={p.origin}
                soldOut={getProductDetail(p.id).stock === 0}
              />
            ))}
          </div>
        ) : (
          <p className="mk-empty">이번 달 제철상품을 준비하고 있어요.</p>
        )}
      </section>

      <section id="concentrate" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <p className="mk-head__eyebrow">YUNJU TOKTOK</p>
            <h2>프리미엄 과일 농축액 베이스</h2>
            <p className="mk-head__desc">{CONCENTRATE_DESC}</p>
          </div>
          <Link href="/support" className="mk-more">
            카페·대량 구매 문의 →
          </Link>
        </div>
        <div className="mk-grid mk-grid--4">
          {concentrates.map((c) => (
            <YunjuCard key={c.id} item={c} whiteBg />
          ))}
        </div>
      </section>

      <section id="juice" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <p className="mk-head__eyebrow">YUNJU JUICE</p>
            <h2>과일즙</h2>
            <p className="mk-head__desc">{JUICE_DESC}</p>
          </div>
          <Link href="/products?q=%EA%B3%BC%EC%9D%BC%EC%A6%99" className="mk-more">
            과일즙 전체 보기 →
          </Link>
        </div>
        <div className="mk-grid mk-grid--4">
          {juices.map((j) => (
            <YunjuCard key={j.id} item={j} />
          ))}
        </div>
      </section>

      <section className="mk-section--tint">
        <div className="mk-wrap">
          <div className="mk-head">
            <div>
              <p className="mk-head__eyebrow">OUR FARMERS</p>
              <h2>천안의 농부들</h2>
              <p className="mk-head__desc">상점마다 농부가 직접 쓴 이야기와 상품이 있어요.</p>
            </div>
            <Link href="/people" className="mk-more">
              농부 전체 보기 →
            </Link>
          </div>
          <div className="mk-grid">
            {farmers.slice(0, 4).map((f) => (
              <Link key={f.id} href={`/people/${f.id}`} className="mk-farmer">
                <img src={f.image} alt="" loading="lazy" />
                <span className="mk-farmer__body">
                  <span className="mk-farmer__meta">
                    {f.region} · {f.years}년째 농사
                  </span>
                  <strong className="mk-farmer__name">{f.name}</strong>
                  <span className="mk-farmer__quote">“{f.quote}”</span>
                  <span className="mk-more">상점 가기 →</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-wrap">
        <div className="mk-join">
          <div>
            <h2>천안에서 농사짓고 계신가요?</h2>
            <p>
              사진 한 장, 가격 하나면 판매를 시작할 수 있어요.
              <br />
              휴대폰으로 올리고, 품절도 버튼 하나로 바꿀 수 있습니다.
            </p>
          </div>
          <Link href="/seller" className="mk-btn mk-btn--dark">
            생산자로 입점하기
          </Link>
        </div>
      </section>
    </div>
  )
}
