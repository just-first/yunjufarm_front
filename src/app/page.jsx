import { Fragment } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { currentMonth, isInSeason, todayIndex } from '@/data/season.js'
import { formatPrice } from '@/data/products.js'
import HeroSlider from '@/components/HeroSlider.jsx'
import MarketCard from '@/components/MarketCard.jsx'
import { listRecipesWithPhoto, listShowcaseFarmers, listStoreProducts } from '@/lib/catalog/storefront.js'
import { listHomeBanners, listHomeSections } from '@/lib/content/home.js'
import './market.css'

// 메인 화면. 상품·농가·레시피는 모두 DB 값입니다. (src/lib/catalog/storefront.js)
// 메인 배너와 섹션 순서·노출은 관리자 콘텐츠 관리에서 정합니다. (src/lib/content/home.js)
// 생산자가 올리거나 품절로 바꾸면 바로 보여야 하므로 요청마다 새로 읽습니다.

const MAX_CARDS = 8
const inSeason = (p, month) => isInSeason({ season: p.season ?? '' }, month)

// 큰 화면: 소개 / 관리자 메인 배너(순서대로) / 오늘의 추천 상품 / 오늘의 추천 레시피.
// 추천 상품은 사진이 있는 판매 중 상품 중 제철 상품을 먼저, 날짜마다 돌아가며 고릅니다.
// 레시피는 완성 사진이 있는 레시피 중 그 원물 상품이 판매 중인 것만 고릅니다. 없으면 그 장은 뺍니다.
function heroSlides(products, recipes, banners, month) {
  const slides = [{ kind: 'intro', key: 'intro' }]
  for (const banner of banners) slides.push({ kind: 'banner', key: `banner-${banner.id}`, banner })
  const day = todayIndex()
  const onSale = products.filter((p) => !p.soldOut && p.image)
  const seasonal = onSale.filter((p) => inSeason(p, month))
  const picks = seasonal.length ? seasonal : onSale

  if (picks.length) {
    const pick = picks[day % picks.length]
    slides.push({ kind: 'pick', key: 'pick', product: pick, seller: pick.farmer.name, price: formatPrice(pick.price) })
  }

  const pool = recipes
    .map((r) => ({ recipe: r, product: onSale.find((p) => p.produceItem === r.produce_item) }))
    .filter((x) => x.product)
  if (pool.length) {
    const { recipe, product } = pool[day % pool.length]
    slides.push({ kind: 'recipe', key: 'recipe', product, seller: product.farmer.name, dish: recipe.title, photo: recipe.image_url })
  }
  return slides
}

export default async function HomePage() {
  await connection()
  const month = currentMonth()
  const [products, recipes, banners, sectionOrder] = await Promise.all([
    listStoreProducts().catch(() => []),
    listRecipesWithPhoto().catch(() => []),
    listHomeBanners(),
    listHomeSections(),
  ])
  // 상품이 있는 농가만 소개합니다.
  const farmers = await listShowcaseFarmers(products).catch(() => [])

  // 제철 상품이 없으면 새로 들어온 상품을 대신 보여 줍니다. 가공식품은 아래 칸에 따로 모읍니다.
  const fresh = products.filter((p) => p.category !== 'base')
  const seasonal = fresh.filter((p) => inSeason(p, month))
  const featured = seasonal.length ? seasonal : fresh
  const processed = products.filter((p) => p.category === 'base')

  // 관리자가 정한 순서대로, 노출을 켠 섹션만 보여 줍니다. 보여 줄 내용이 없는 섹션은 저절로 빠집니다.
  const sections = {
    season: (
      <section id="season" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <p className="mk-head__eyebrow">{seasonal.length ? 'SEASONAL PICK' : 'NEW'}</p>
            <h2>{seasonal.length ? '이달의 제철상품' : '새로 들어온 상품'}</h2>
            <p className="mk-head__desc">
              {seasonal.length ? `${month}월에 가장 맛있는 농산물이에요.` : '생산자가 직접 올린 상품이에요.'}
            </p>
          </div>
          <Link href="/products" className="mk-more">
            전체 보기 →
          </Link>
        </div>
        {featured.length > 0 ? (
          <div className="mk-grid">
            {featured.slice(0, MAX_CARDS).map((p) => (
              <MarketCard key={p.id} product={p} farmer={p.farmer} badge={p.origin} soldOut={p.soldOut} />
            ))}
          </div>
        ) : (
          <p className="mk-empty">아직 판매 중인 상품이 없어요. 생산자가 상품을 올리면 여기에 보여요.</p>
        )}
      </section>
    ),
    processed: processed.length > 0 ? (
      <section id="processed" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <p className="mk-head__eyebrow">PROCESSED</p>
            <h2>가공식품</h2>
            <p className="mk-head__desc">농축액·과일즙처럼 만들어서 파는 상품이에요.</p>
          </div>
          <Link href="/support" className="mk-more">
            카페·대량 구매 문의 →
          </Link>
        </div>
        <div className="mk-grid mk-grid--4">
          {processed.slice(0, MAX_CARDS).map((p) => (
            <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
          ))}
        </div>
      </section>
    ) : null,
    farmers: farmers.length > 0 ? (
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
                {f.image ? <img src={f.image} alt="" loading="lazy" /> : <span className="mk-farmer__noimg" aria-hidden="true" />}
                <span className="mk-farmer__body">
                  <span className="mk-farmer__meta">{[f.region, f.years && `${f.years}년째 농사`].filter(Boolean).join(' · ')}</span>
                  <strong className="mk-farmer__name">{f.name}</strong>
                  {f.quote && <span className="mk-farmer__quote">“{f.quote}”</span>}
                  <span className="mk-more">상점 가기 →</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    ) : null,
    join: (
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
    ),
  }

  return (
    <div className="mk">
      <section className="mk-hero mk-wrap">
        <h1 className="sr-only">윤주(주)농업회사법인 로컬마켓</h1>
        <HeroSlider slides={heroSlides(products, recipes, banners, month)} />
      </section>

      {sectionOrder.map((kind) => (
        <Fragment key={kind}>{sections[kind]}</Fragment>
      ))}
    </div>
  )
}
