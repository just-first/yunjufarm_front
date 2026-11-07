import { Fragment } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { currentMonth, isInSeason, todayIndex } from '@/data/season.js'
import { formatPrice } from '@/data/products.js'
import { SHIPPING_RULES, hourLabel, shippingFeeLabel, weekdaysLabel } from '@/data/shipping.js'
import HeroSlider from '@/components/HeroSlider.jsx'
import HomeProductTabs from '@/components/HomeProductTabs.jsx'
import MarketCard from '@/components/MarketCard.jsx'
import { HandshakeIcon, SproutIcon, TruckIcon } from '@/components/Icons.jsx'
import { listRecipesWithPhoto, listShowcaseFarmers, listStoreProducts } from '@/lib/catalog/storefront.js'
import { listHomeBanners, listHomeSections } from '@/lib/content/home.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import './market.css'

// 메인 화면. 상품·농가·레시피는 모두 DB 값입니다. (src/lib/catalog/storefront.js)
// 메인 배너와 섹션 순서·노출은 관리자 콘텐츠 관리에서 정합니다. (src/lib/content/home.js)
// 배송 안내 띠는 관리자 설정의 배송 규칙에서 만듭니다. (src/lib/settings/site.js)
// 생산자가 올리거나 품절로 바꾸면 바로 보여야 하므로 요청마다 새로 읽습니다.

const MAX_CARDS = 8
const inSeason = (p, month) => isInSeason({ season: p.season ?? '' }, month)

// 분류 바로가기 칸. 사진은 그 분류의 판매 중 상품 사진을 쓰고, 없으면 기본 사진을 씁니다.
const CATEGORY_TILES = [
  { id: 'produce', label: '농산물', desc: '밭에서 거둔 그대로', fallback: '/images/market.jpg' },
  { id: 'set', label: '선물세트', desc: '한 상자에 골라 담은', fallback: '/images/pear.jpg' },
  { id: 'base', label: '가공식품', desc: '즙·농축액으로 만든', fallback: '/images/juice-pear.jpg' },
]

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

// 큰 화면 아래 안내 띠. 모두 관리자 설정값에서 만든 사실만 적습니다.
function promises(rules) {
  return [
    {
      Icon: TruckIcon,
      title: `${hourLabel(rules.cutoffHour)} 전 주문은 그날 발송`,
      desc: `${weekdaysLabel(rules.shipWeekdays)} 발송 · ${rules.transitDays === 1 ? '다음 날' : `${rules.transitDays}일 뒤`} 도착 예정`,
    },
    { Icon: HandshakeIcon, title: '생산자가 직접 보내요', desc: '천안 농가에서 포장해 바로 발송' },
    { Icon: SproutIcon, title: '산지·수확 시기 표시', desc: '상품마다 생산자가 직접 적어요' },
    { Icon: BoxIcon, title: shippingFeeLabel(rules), desc: '생산자마다 다를 수 있어요' },
  ]
}

function BoxIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
      <path d="M3 7.5 12 12l9-4.5M12 12v9" />
    </svg>
  )
}

export default async function HomePage() {
  await connection()
  const month = currentMonth()
  const [products, recipes, banners, sectionOrder, shipping] = await Promise.all([
    listStoreProducts().catch(() => []),
    listRecipesWithPhoto().catch(() => []),
    listHomeBanners(),
    listHomeSections(),
    getShippingDefaults().catch(() => SHIPPING_RULES),
  ])
  // 상품이 있는 농가만 소개합니다. 회사(윤주) 직영 상점은 '농부' 소개에서 뺍니다.
  const farmers = (await listShowcaseFarmers(products).catch(() => [])).filter((f) => !f.name.includes('윤주'))

  const byCategory = (id) => products.filter((p) => p.category === id)
  const fresh = products.filter((p) => p.category !== 'base')
  const seasonal = fresh.filter((p) => inSeason(p, month))
  const processed = byCategory('base')
  const sets = byCategory('set')

  // 판매 중인 상품 탭: 제철(없으면 새로 들어온 상품) / 분류별. 상품이 없는 탭은 뺍니다.
  const productTabs = [
    seasonal.length
      ? { id: 'season', label: `${month}월 제철`, products: seasonal }
      : { id: 'new', label: '새로 들어온 상품', products: fresh },
    ...CATEGORY_TILES.map((c) => ({ id: c.id, label: c.label, products: byCategory(c.id) })),
  ]
    .filter((t) => t.products.length > 0)
    .map((t) => ({ ...t, products: t.products.slice(0, MAX_CARDS) }))

  const tiles = CATEGORY_TILES.map((c) => {
    const list = byCategory(c.id)
    return { ...c, count: list.length, image: list.find((p) => p.image && !p.soldOut)?.image ?? c.fallback }
  })
  const giftImage = sets.find((p) => p.image)?.image

  // 관리자가 정한 순서대로, 노출을 켠 섹션만 보여 줍니다. 보여 줄 내용이 없는 섹션은 저절로 빠집니다.
  const sections = {
    season: (
      <section id="season" className="mk-section mk-wrap">
        <HomeProductTabs
          title="지금 판매 중인 상품"
          desc={seasonal.length ? `${month}월에 거두는 상품을 먼저 보여 드려요.` : '생산자가 직접 올린 상품이에요.'}
          tabs={productTabs}
        />
      </section>
    ),
    processed: processed.length > 0 ? (
      <section id="processed" className="mk-section mk-wrap">
        <div className="mk-head">
          <div>
            <h2>가공식품</h2>
            <p className="mk-head__desc">농축액·과일즙처럼 만들어서 파는 상품이에요.</p>
          </div>
          <Link href="/support" className="mk-more">
            카페·대량 구매 문의 →
          </Link>
        </div>
        <div className="mk-grid mk-grid--home">
          {processed.slice(0, MAX_CARDS).map((p) => (
            <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
          ))}
        </div>
      </section>
    ) : null,
    // 왼쪽 소개 칸 + 오른쪽 농가 카드. 농가가 적어도 칸이 비어 보이지 않게 소개 칸을 함께 둡니다.
    farmers: farmers.length > 0 ? (
      <section className="mk-section mk-wrap">
        <div className="mk-farmers">
          <div className="mk-farmers__intro">
            <p className="mk-farmers__eyebrow">생산자 {farmers.length}곳</p>
            <h2>천안의 농부들</h2>
            <p>상점마다 농부가 직접 쓴 이야기와 상품이 있어요. 누가 어디서 길렀는지 보고 고르세요.</p>
            <Link href="/people" className="mk-btn mk-btn--green">
              생산자 전체 보기
            </Link>
          </div>
          <div className="mk-farmers__list">
            {farmers.slice(0, 3).map((f) => (
              <Link key={f.id} href={`/people/${f.id}`} className="mk-farmer">
                {f.image ? <img src={f.image} alt="" loading="lazy" /> : <span className="mk-farmer__noimg" aria-hidden="true" />}
                <span className="mk-farmer__body">
                  {(f.region || f.years) && (
                    <span className="mk-farmer__meta">{[f.region, f.years && `${f.years}년째 농사`].filter(Boolean).join(' · ')}</span>
                  )}
                  <strong className="mk-farmer__name">{f.name}</strong>
                  {f.quote && <span className="mk-farmer__quote">“{f.quote}”</span>}
                  <span className="mk-farmer__go">상점 가기 →</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    ) : null,
    // 왼쪽: 선물세트 상품이 있으면 선물세트, 없으면 생산자 소개. 오른쪽: 생산자 입점 안내.
    join: (
      <section className="mk-wrap">
        <div className="mk-duo">
          {sets.length > 0 ? (
            <Link href="/products?category=set" className="mk-duo__card mk-duo__card--dark">
              <span className="mk-duo__text">
                <span className="mk-duo__label">선물세트 {sets.length}종</span>
                <strong>천안 농가 선물세트</strong>
                <span className="mk-duo__link">선물세트 보기 →</span>
              </span>
              <img src={giftImage ?? '/images/pear.jpg'} alt="" loading="lazy" />
            </Link>
          ) : (
            <Link href="/people" className="mk-duo__card mk-duo__card--dark">
              <span className="mk-duo__text">
                <span className="mk-duo__label">{farmers.length > 0 ? `천안 생산자 ${farmers.length}곳` : '천안 생산자'}</span>
                <strong>누가 길렀는지 보고 사세요</strong>
                <span className="mk-duo__link">생산자 소개 보기 →</span>
              </span>
              <img src={farmers.find((f) => f.image)?.image ?? '/images/harvest.jpg'} alt="" loading="lazy" />
            </Link>
          )}
          <div className="mk-duo__card mk-duo__card--light">
            <span className="mk-duo__text">
              <span className="mk-duo__label">생산자 입점</span>
              <strong>천안에서 농사짓고 계신가요?</strong>
              <span>사진과 가격만 올리면 판매를 시작할 수 있어요.</span>
            </span>
            <Link href="/seller-apply" className="mk-btn mk-btn--green">
              입점 신청하기
            </Link>
          </div>
        </div>
      </section>
    ),
  }

  return (
    <div className="mk mk-home">
      <section className="mk-hero">
        <h1 className="sr-only">윤주(주)농업회사법인 로컬마켓</h1>
        <HeroSlider slides={heroSlides(products, recipes, banners, month)} />
      </section>

      <section className="mk-wrap" aria-label="배송 안내">
        <ul className="mk-promise">
          {promises(shipping).map(({ Icon, title, desc }) => (
            <li key={title}>
              <Icon className="mk-promise__icon" />
              <span>
                <strong>{title}</strong>
                <small>{desc}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <nav className="mk-wrap mk-cats" aria-label="상품 분류 바로가기">
        {tiles.map((t) => (
          <Link key={t.id} href={`/products?category=${t.id}`} className={`mk-cat mk-cat--${t.id}`}>
            <span className="mk-cat__text">
              <small>{t.desc}</small>
              <strong>{t.label}</strong>
              <span className="mk-cat__count">{t.count > 0 ? `${t.count}개 판매 중` : '상품 준비 중'}</span>
              <span className="mk-cat__go">보러 가기 →</span>
            </span>
            <img src={t.image} alt="" loading="lazy" />
          </Link>
        ))}
      </nav>

      {sectionOrder.map((kind) => (
        <Fragment key={kind}>{sections[kind]}</Fragment>
      ))}
    </div>
  )
}
