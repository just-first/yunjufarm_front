import { Fragment } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { currentMonth, isInSeason, todayIndex } from '@/data/season.js'
import { formatPrice } from '@/data/products.js'
import HeroSlider from '@/components/HeroSlider.jsx'
import HomePopup from '@/components/HomePopup.jsx'
import HomeProductTabs from '@/components/HomeProductTabs.jsx'
import MarketCard from '@/components/MarketCard.jsx'
import { listRecipesWithPhoto, listShowcaseFarmers, listStoreProducts } from '@/lib/catalog/storefront.js'
import { listHomeBanners, listHomePopups, listHomeSections } from '@/lib/content/home.js'
import './market.css'

// 메인 화면. 상품·농가·레시피는 모두 DB 값입니다. (src/lib/catalog/storefront.js)
// 메인 배너와 섹션 순서·노출은 관리자 콘텐츠 관리에서 정합니다. (src/lib/content/home.js)
// 배송 안내 띠는 관리자 설정의 배송 규칙에서 만듭니다. (src/lib/settings/site.js)
// 생산자가 올리거나 품절로 바꾸면 바로 보여야 하므로 요청마다 새로 읽습니다.

const MAX_CARDS = 8
const inSeason = (p, month) => isInSeason({ season: p.season ?? '' }, month)

// '추천 상품' 탭: 큰 화면 '오늘의 추천 상품'과 같은 기준.
// 사진이 있는 판매 중 상품 중 이번 달 제철을 먼저, 그다음 나머지를 두고, 시작 위치를 날짜마다 돌립니다.
function recommended(products, month) {
  const onSale = products.filter((p) => !p.soldOut && p.image)
  // 제철 묶음과 나머지 묶음을 각각 날짜마다 돌려서, 제철이 늘 앞에 오게 합니다.
  const rotate = (list) => {
    if (!list.length) return list
    const start = todayIndex() % list.length
    return [...list.slice(start), ...list.slice(0, start)]
  }
  return [...rotate(onSale.filter((p) => inSeason(p, month))), ...rotate(onSale.filter((p) => !inSeason(p, month)))]
}

// 상품 탭에 쓰는 분류
const CATEGORY_TILES = [
  { id: 'produce', label: '농산물' },
  { id: 'set', label: '선물세트' },
  { id: 'base', label: '가공식품' },
]

// 큰 화면 기본 소개 장. 관리자 메인 배너가 하나도 켜져 있지 않을 때만 씁니다. (사진 출처: src/data/credits.js)
const INTRO_SLIDES = [
  {
    key: 'intro-orchard',
    photo: '/images/hero-apple.jpg',
    light: '천안 농부가',
    bold: '오늘 딴 배',
    desc: '산지에서 바로, 수확한 그대로. 누가 어디서 길렀는지까지 한눈에.',
    link: { href: '/products', label: '상품 보러 가기' },
  },
  {
    key: 'intro-farmer',
    photo: '/images/hero-farmer.jpg',
    light: '누가 길렀는지',
    bold: '보고 고르세요',
    desc: '상점마다 농부가 직접 쓴 이야기와 상품이 있어요.',
    link: { href: '/people', label: '생산자 만나기' },
  },
  {
    key: 'intro-season',
    photo: '/images/hero-strawberry.jpg',
    light: '밭에서 막 거둔',
    bold: '제철 농산물',
    desc: '이달에 거두는 농산물을 먼저 모아 보여 드려요.',
    link: { href: '/#season', label: '제철 상품 보기' },
  },
]

// 큰 화면: 관리자 메인 배너(없으면 기본 소개 장) / 오늘의 추천 상품 / 오늘의 추천 레시피.
// 추천 상품은 사진이 있는 판매 중 상품 중 제철 상품을 먼저, 날짜마다 돌아가며 고릅니다.
// 레시피는 완성 사진이 있는 레시피 중 그 원물 상품이 판매 중인 것만 고릅니다. 없으면 그 장은 뺍니다.
function heroSlides(products, recipes, banners, month) {
  // 관리자가 노출을 켠 배너가 있으면 그 배너들이 맨 앞을 차지하고, 없으면 기본 소개 장 3장을 씁니다.
  const slides = banners.length
    ? banners.map((banner) => ({ kind: 'banner', key: `banner-${banner.id}`, banner }))
    : INTRO_SLIDES.map((intro) => ({ kind: 'intro', key: intro.key, intro }))
  const day = todayIndex()
  const onSale = products.filter((p) => !p.soldOut && p.image)
  const seasonal = onSale.filter((p) => inSeason(p, month))
  const picks = seasonal.length ? seasonal : onSale

  // 오늘의 추천 상품은 첫 소개 장 바로 다음(두 번째)에 둡니다.
  if (picks.length) {
    const pick = picks[day % picks.length]
    slides.splice(1, 0, { kind: 'pick', key: 'pick', product: pick, seller: pick.farmer.name, price: formatPrice(pick.price) })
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
  const [products, recipes, banners, sectionOrder, popups] = await Promise.all([
    listStoreProducts().catch(() => []),
    listRecipesWithPhoto().catch(() => []),
    listHomeBanners(),
    listHomeSections(),
    listHomePopups(),
  ])
  // 상품이 있는 농가만 소개합니다. 회사(윤주) 직영 상점은 '농부' 소개에서 뺍니다.
  const farmers = (await listShowcaseFarmers(products).catch(() => [])).filter((f) => !f.name.includes('윤주'))

  const byCategory = (id) => products.filter((p) => p.category === id)
  const fresh = products.filter((p) => p.category !== 'base')
  const seasonal = fresh.filter((p) => inSeason(p, month))
  const processed = byCategory('base')
  const sets = byCategory('set')

  // 판매 중인 상품 탭: 추천 / 제철(없으면 새로 들어온 상품) / 분류별. 상품이 없는 탭은 뺍니다.
  const productTabs = [
    { id: 'pick', label: '추천 상품', products: recommended(products, month) },
    seasonal.length
      ? { id: 'season', label: `${month}월 제철`, products: seasonal }
      : { id: 'new', label: '새로 들어온 상품', products: fresh },
    ...CATEGORY_TILES.map((c) => ({ id: c.id, label: c.label, products: byCategory(c.id) })),
  ]
    .filter((t) => t.products.length > 0)
    .map((t) => ({ ...t, products: t.products.slice(0, MAX_CARDS) }))

  const giftImage = sets.find((p) => p.image)?.image

  // 관리자가 정한 순서대로, 노출을 켠 섹션만 보여 줍니다. 보여 줄 내용이 없는 섹션은 저절로 빠집니다.
  const sections = {
    season: (
      <section id="season" className="mk-section mk-wrap">
        <HomeProductTabs
          title="지금 판매 중인 상품"
          desc={seasonal.length ? `${month}월 제철 수확물 먼저` : '생산자가 직접 올린 상품'}
          tabs={productTabs}
        />
      </section>
    ),
    processed: processed.length > 0 ? (
      <section id="processed" className="mk-section mk-wrap">
        <div className="mk-title">
          <h2>
            <Link href="/products?category=base">가공식품</Link>
          </h2>
          <p>천안 과일로 만든 농축액·과일즙</p>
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
            <p>농부가 직접 쓴 이야기와 상품. 누가, 어디서 길렀는지 보고 고르는 장보기.</p>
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
                <span className="mk-duo__desc">농가에서 직접 골라 담은 상자예요.</span>
              </span>
              <img src={giftImage ?? '/images/pear.jpg'} alt="" loading="lazy" />
            </Link>
          ) : (
            <Link href="/people" className="mk-duo__card mk-duo__card--dark">
              <span className="mk-duo__text">
                <span className="mk-duo__label">{farmers.length > 0 ? `천안 생산자 ${farmers.length}곳` : '천안 생산자'}</span>
                <strong>누가 길렀는지 보고 사는 장보기</strong>
                <span className="mk-duo__desc">상점마다 농부가 쓴 이야기와 상품이 있어요.</span>
              </span>
              <img src={farmers.find((f) => f.image)?.image ?? '/images/harvest.jpg'} alt="" loading="lazy" />
            </Link>
          )}
          <div className="mk-duo__card mk-duo__card--light">
            <span className="mk-duo__text">
              <span className="mk-duo__label">생산자 입점</span>
              <strong>천안에서 농사짓고 계신가요?</strong>
              <span className="mk-duo__desc">사진과 가격만 올리면 바로 판매 시작</span>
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
      <section className="mk-hero mk-wrap">
        <h1 className="sr-only">윤주(주)농업회사법인 로컬마켓</h1>
        <HeroSlider slides={heroSlides(products, recipes, banners, month)} />
      </section>

      {sectionOrder.map((kind) => (
        <Fragment key={kind}>{sections[kind]}</Fragment>
      ))}

      {/* 관리자 → 콘텐츠 관리 → 팝업에서 켠 팝업 (없으면 아무것도 그리지 않음) */}
      {popups.length > 0 && <HomePopup popups={popups} />}
    </div>
  )
}
