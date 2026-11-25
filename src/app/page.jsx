import { Fragment } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { currentMonth, isInSeason, todayIndex } from '@/data/season.js'
import { formatPrice } from '@/data/products.js'
import { PRODUCE_KINDS, inCategory } from '@/data/marketItems.js'
import HeroSlider from '@/components/HeroSlider.jsx'
import HomePopup from '@/components/HomePopup.jsx'
import HomeProductTabs from '@/components/HomeProductTabs.jsx'
import MarketCard from '@/components/MarketCard.jsx'
import { SproutIcon, TruckIcon, UserIcon } from '@/components/Icons.jsx'
import { listRecipesWithPhoto, listShowcaseFarmers, listStoreProducts } from '@/lib/catalog/storefront.js'
import { listHomeBanners, listHomePopups, listHomeSections } from '@/lib/content/home.js'
import './market.css'
import './home.css'

// 메인 화면. 상품·농가·레시피는 모두 DB 값입니다. (src/lib/catalog/storefront.js)
// 메인 배너와 섹션 순서·노출은 관리자 콘텐츠 관리에서 정합니다. (src/lib/content/home.js)
// 배송 안내 띠는 관리자 설정의 배송 규칙에서 만듭니다. (src/lib/settings/site.js)
// 생산자가 올리거나 품절로 바꾸면 바로 보여야 하므로 요청마다 새로 읽습니다.

// 한 줄에 4장씩 두 줄. 더 보려면 '상품 전체 보기'로 갑니다.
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

// 큰 화면 바로 아래 띠: 이 장터가 지키는 것 네 가지 (메인 브랜치와 같은 디자인)
const LeafIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19c2-4 5-7 9-9" />
  </svg>
)
const PROMISES = [
  { icon: TruckIcon, title: '산지 직송', desc: '농가가 직접 포장해 보내요' },
  { icon: LeafIcon, title: '제철 먼저', desc: '이번 달 수확물을 먼저 보여 드려요' },
  { icon: UserIcon, title: '누가 길렀는지', desc: '상품마다 생산자와 산지를 밝혀요' },
  { icon: SproutIcon, title: '지역 농가와 함께', desc: '생산자가 직접 입점해 팔아요' },
]

// 종류 바로가기: 과일 · 채소 · 곡류 · 선물세트 · 가공식품.
// 사진은 그 종류의 판매 중 상품 대표 사진(DB)이고, 이번 달 제철 상품을 먼저 씁니다.
// 판매 중인 상품이 없는 종류(예: 곡류 상품이 아직 없을 때)는 빈 칸 대신 뺍니다.
// used: 위쪽(소식 카드·상품 칸)에 이미 나온 사진. 같은 사진이 두 번 보이지 않게, 다른 상품 사진이 있으면 그것을 씁니다.
function shortcutTiles(products, month, used = new Set()) {
  const kinds = [...PRODUCE_KINDS, ...CATEGORY_TILES.filter((c) => c.id !== 'produce')]
  return kinds
    .map((k) => {
      const all = products.filter((p) => inCategory(p, k.id) && p.image && !p.soldOut)
      const fresh = all.filter((p) => !used.has(p.image))
      const list = fresh.length ? fresh : all
      const cover = list.find((p) => inSeason(p, month)) ?? list[0]
      if (cover) used.add(cover.image)
      return cover ? { key: k.id, label: k.label, image: cover.image, href: `/products?category=${k.id}` } : null
    })
    .filter(Boolean)
}

// 큰 화면: 관리자 메인 배너 / 오늘의 추천 상품 / 오늘의 추천 레시피. 모두 DB 값이고, 코드에 박아 둔 기본 장은 없습니다.
// 추천 상품은 사진이 있는 판매 중 상품 중 제철 상품을 먼저, 날짜마다 돌아가며 고릅니다.
// 레시피는 완성 사진이 있는 레시피 중 그 원물 상품이 판매 중인 것만 고릅니다. 없으면 그 장은 뺍니다.
// 셋 다 없으면 큰 화면 자체를 그리지 않습니다.
function heroSlides(products, recipes, banners, month) {
  // 관리자가 노출을 켠 배너가 맨 앞을 차지합니다.
  const slides = banners.map((banner) => ({ kind: 'banner', key: `banner-${banner.id}`, banner }))
  const day = todayIndex()
  const onSale = products.filter((p) => !p.soldOut && p.image)
  const seasonal = onSale.filter((p) => inSeason(p, month))
  const picks = seasonal.length ? seasonal : onSale

  // 오늘의 추천 상품은 첫 배너 바로 다음(두 번째)에 둡니다. 배너가 없으면 맨 앞.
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
  // 회사(윤주) 직영 상점인지. 직영 상점은 '농부' 소개에서 빼고, '윤주가 직접 만든' 섹션에만 씁니다.
  const isYunju = (name) => String(name ?? '').includes('윤주')
  // 상품이 있는 농가만 소개합니다.
  const farmers = (await listShowcaseFarmers(products).catch(() => [])).filter((f) => !isYunju(f.name))

  const byCategory = (id) => products.filter((p) => p.category === id)
  const fresh = products.filter((p) => p.category !== 'base')
  const seasonal = fresh.filter((p) => inSeason(p, month))
  // 윤주가 직접 만든 가공식품만. 다른 농가가 올린 가공식품은 섞지 않습니다.
  const processed = byCategory('base').filter((p) => isYunju(p.farmer?.name))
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

  const used = new Set((productTabs[0]?.products ?? []).map((p) => p.image))
  const tiles = shortcutTiles(products, month, used)

  const slides = heroSlides(products, recipes, banners, month)

  // 관리자가 정한 순서대로, 노출을 켠 섹션만 보여 줍니다. 보여 줄 내용이 없는 섹션은 저절로 빠집니다.
  const sections = {
    season: (
      <section id="season" className="mk hm hm-season" aria-labelledby="hm-season-h">
        <div className="container">
          <HomeProductTabs
            title="지금 판매 중인 상품"
            desc={seasonal.length ? `${month}월 제철 수확물 먼저` : '생산자가 직접 올린 상품'}
            tabs={productTabs}
          />
        </div>
      </section>
    ),
    // 브랜드 띠: 페이지에서 하나뿐인 초록 바탕 구간
    processed: processed.length > 0 ? (
      <section id="processed" className="mk hm hm-band" aria-labelledby="hm-processed-h">
        <div className="container">
          <div className="hm-head hm-head--row">
            <div>
              <p className="hm-label">상품 {processed.length}종</p>
              <h2 id="hm-processed-h">
                <Link href={`/people/${processed[0].farmer.id}`}>윤주가 직접 만든</Link>
              </h2>
              <p className="hm-head__line">윤주가 직접 만들어 보내는 상품</p>
            </div>
            {/* 오른쪽: 짧은 안내 + 버튼 두 개 ('천안의 농부들' 제목 줄과 같은 배치) */}
            <div className="hm-head__aside">
              <p className="hm-head__line">
                윤주가 원료 고르기부터 포장까지 직접 챙겨요.
                <br />
                카페·식당 대량 구매는 고객센터로 문의해 주세요.
              </p>
              <div className="hm-btns">
                <Link href="/products?category=base" className="hm-btn hm-btn--secondary">
                  가공식품 전체 보기
                </Link>
                <Link href="/support" className="hm-btn hm-btn--secondary">
                  대량 구매 문의
                </Link>
              </div>
            </div>
          </div>
          <div className="hm-grid">
            {processed.slice(0, MAX_CARDS).map((p) => (
              <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
            ))}
          </div>
        </div>
      </section>
    ) : null,
    farmers: farmers.length > 0 ? (
      <section id="farmers" className="mk hm hm-farmers" aria-labelledby="hm-farmers-h">
        <div className="container">
          <div className="hm-head hm-head--row">
            <div>
              <p className="hm-label">생산자 {farmers.length}곳</p>
              <h2 id="hm-farmers-h">천안의 농부들</h2>
            </div>
            <div className="hm-head__aside">
              <p className="hm-head__line">농부가 직접 쓴 이야기와 상품. 누가, 어디서 길렀는지 보고 고르는 장보기.</p>
              <Link href="/people" className="hm-btn hm-btn--secondary">
                생산자 전체 보기
              </Link>
            </div>
          </div>
          <ul className="hm-tiles hm-tiles--3">
            {farmers.slice(0, 3).map((f) => (
              <li key={f.id}>
                <Link href={`/people/${f.id}`} className="hm-tile hm-tile--link">
                  <span className="hm-tile__media hm-tile__media--wide">
                    {f.image ? <img src={f.image} alt="" loading="lazy" /> : null}
                  </span>
                  {(f.region || f.years) && (
                    <span className="hm-tile__label">{[f.region, f.years && `${f.years}년째 농사`].filter(Boolean).join(' · ')}</span>
                  )}
                  <h3 className="hm-tile__title">{f.name}</h3>
                  {f.quote && <span className="hm-tile__line">“{f.quote}”</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    ) : null,
    // 마무리: 생산자 입점 안내 + 선물세트(있으면) 버튼, 그 아래 밭 사진.
    join: (
      <section id="join" className="mk hm hm-close" aria-labelledby="hm-join-h">
        <div className="container">
          <div className="hm-head hm-head--row">
            <div>
              <h2 id="hm-join-h">천안에서 농사짓고 계신가요?</h2>
              <p className="hm-head__line">사진과 가격만 올리면 바로 판매를 시작할 수 있어요.</p>
            </div>
            <div className="hm-btns">
              <Link href="/seller-apply" className="hm-btn hm-btn--primary">
                입점 신청하기
              </Link>
              {sets.length > 0 ? (
                <Link href="/products?category=set" className="hm-btn hm-btn--secondary">
                  선물세트 {sets.length}종 보기
                </Link>
              ) : (
                <Link href="/people" className="hm-btn hm-btn--secondary">
                  생산자 둘러보기
                </Link>
              )}
            </div>
          </div>
          <div className="hm-close__photo">
            <img src="/images/harvest.jpg" alt="밭에서 갓 뽑은 당근을 거두는 손" loading="lazy" />
          </div>
        </div>
      </section>
    ),
  }

  return (
    <>
      {/* 큰 화면: 메인 브랜치와 같은 영상·배너 슬라이드 (market.css의 .mk-home .mk-hero) */}
      <div className="mk mk-home">
        <h1 className="sr-only">윤주(주)농업회사법인 로컬마켓</h1>
        {slides.length > 0 && (
          <section className="mk-hero">
            <HeroSlider slides={slides} />
          </section>
        )}

        {/* 바로 아래 붙는 약속 띠와 종류 바로가기 (메인 브랜치와 같은 디자인, 사이 여백 없음) */}
        <section className="mk-promise-band" aria-label="윤주 로컬마켓의 약속">
          <ul className="mk-wrap mk-promise">
            {PROMISES.map(({ icon: Icon, title, desc }) => (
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

        {tiles.length > 0 && (
          <section className="mk-section mk-wrap">
            <div className="mk-title">
              <h2>종류별로 둘러보기</h2>
            </div>
            <ul className="mk-shortcuts">
              {tiles.map((t) => (
                <li key={t.key}>
                  <Link href={t.href} className="mk-shortcut">
                    <img src={t.image} alt="" loading="lazy" />
                    <span>{t.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {sectionOrder.map((kind) => (
        <Fragment key={kind}>{sections[kind]}</Fragment>
      ))}

      {/* 관리자 → 콘텐츠 관리 → 팝업에서 켠 팝업 (없으면 아무것도 그리지 않음) */}
      {popups.length > 0 && <HomePopup popups={popups} />}
    </>
  )
}
