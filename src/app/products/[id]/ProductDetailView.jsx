'use client'

import { flyToCart } from '@/components/cartFly.js'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatPrice } from '@/data/products.js'
import { useCart } from '@/components/cart.js'
import { ORDERING_OPEN } from '@/components/orders.js'
import WishButton from '@/components/WishButton.jsx'
import { company } from '@/data/company.js'
import MarketCard from '@/components/MarketCard.jsx'
import { averageRating } from '@/lib/catalog/rating.js'
import { BRIX_BASIS } from '@/lib/catalog/brixCertificate.js'
import FarmerStory from './FarmerStory.jsx'
import ShippingSchedule, { ShelfLife } from './ShippingSchedule.jsx'
import { SHIPPING_RULES, closedDaysLabel, hourLabel, shippingFeeLabel } from '@/data/shipping.js'
import ProductNotice from './ProductNotice.jsx'
import RecipeDialog from './RecipeDialog.jsx'
import SellerIdentity from './SellerIdentity.jsx'
import ProductQna from './ProductQna.jsx'
import PurchaseGuide from './PurchaseGuide.jsx'
import './pdp.css'

// 상품 상세. 저장된 값만 그립니다. 값이 없는 칸·섹션은 '입력 예정' 같은 자리 표시 없이 빠집니다.
// 값은 page.jsx가 src/lib/catalog/productPage.js로 DB에서 만들어 넘깁니다.
// preview: 판매자 센터의 '상품 페이지 미리보기'(seller/ProductPreview.jsx). 저장 전 폼 값으로 같은 화면을 그리되,
// 담기·구매·찜·문의는 눌리지 않고 링크는 다른 화면으로 가지 않습니다. 레시피는 불러오지 않고 previewRecipes를 보여 줍니다.

const has = (value) => (Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '')
// '확인 중'은 생산자가 아직 확인하지 못했다는 표시입니다. 고시 표에만 그대로 두고, 위쪽 요약에서는 빈 값처럼 뺍니다.
const known = (value) => has(value) && value !== '확인 중'

// 상세 이미지가 이 비율(세로/가로)보다 길면 접어 두고 '펼쳐 보기'로 엽니다.
const TALL_RATIO = 2

// 농가 이야기는 이름·지역 말고 보여 줄 값이 있을 때만 엽니다.
const hasStory = (farmer) => Boolean(farmer && (farmer.image || farmer.quote || farmer.story?.length || farmer.years))

const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' })

// 카드 글 → 문단. 판매자가 줄을 바꿨으면 그대로, 아니면 두 문장씩 묶습니다.
function paragraphs(text) {
  const lines = text.split(/\n+/).map((t) => t.trim()).filter(Boolean)
  if (lines.length > 1) return lines
  // 마침표 뒤에 띄어쓰기가 있어야 문장 끝으로 봅니다. (7.5kg 같은 숫자는 나누지 않음)
  const sentences = text.split(/(?<=[.!?。]["'”’)]?)\s+/).map((t) => t.trim()).filter(Boolean)
  const out = []
  for (let k = 0; k < sentences.length; k += 2) out.push(sentences.slice(k, k + 2).join(' '))
  return out
}

const recipeMeta = (c) => [c.difficulty, c.minutes && `${c.minutes}분`].filter(Boolean).join(' · ')

// '이렇게 드셔보세요'. onOpen이 없으면(미리보기) 카드를 누를 수 없게 그립니다.
function DishRecipes({ dishes, cards, onOpen }) {
  const byTitle = new Map(cards.map((c) => [c.title, c]))
  const withRecipe = dishes.filter((d) => byTitle.has(d)).map((d) => byTitle.get(d))
  const nameOnly = dishes.filter((d) => !byTitle.has(d))
  return (
    <div className="desc-recipes">
      <h3>이렇게 드셔보세요</h3>
      {withRecipe.length > 0 && (
        <ul className="recipe-list">
          {withRecipe.map((c) => {
            const Tag = onOpen ? 'button' : 'div'
            const meta = recipeMeta(c)
            return (
              <li key={c.title}>
                <Tag {...(onOpen && { type: 'button', onClick: () => onOpen(c.title) })} className="recipe-item">
                  <span className="recipe-item__head">
                    <strong>{c.title}</strong>
                    {meta && <small>{meta}</small>}
                  </span>
                  {c.summary && <span className="recipe-item__sum">{c.summary}</span>}
                  {onOpen && <span className="recipe-item__more">레시피 보기</span>}
                </Tag>
              </li>
            )
          })}
        </ul>
      )}
      {nameOnly.length > 0 && (
        <p className={withRecipe.length ? 'recipe-others' : 'recipe-names'}>
          {withRecipe.length > 0 && '그 밖에 어울리는 요리 · '}
          {nameOnly.join(', ')}
        </p>
      )}
    </div>
  )
}

/** 소비기한·보관 칸을 그릴 값이 하나라도 있는지 */
const hasShelfInfo = (detail, product) =>
  Boolean(detail.shelfLifeDays || detail.consumeBy || detail.storageType || detail.storageTemp || has(product.storage))
export default function ProductDetailView({
  product,
  detail,
  farmer,
  seller,
  market,
  reviews = [],
  reviewStats = null,
  related = [],
  shipping,
  brix = null,
  preview = false,
  previewRecipes = [],
}) {
  const [option, setOption] = useState(product.options.includes(product.unit) ? product.unit : product.options[0])
  const [qty, setQty] = useState(1)
  const [shot, setShot] = useState(0)
  const [toast, setToast] = useState('')
  // 휴대폰에서 위쪽 구매 버튼이 화면 밖으로 나가면 아래에 고정 구매 바를 띄웁니다(어르신이 다시 올라가지 않게).
  const [buyBar, setBuyBar] = useState(false)
  const [recipe, setRecipe] = useState(null) // 열려 있는 레시피의 요리 이름
  // 긴 상세 이미지: tall이면 접어 두고, open이면 펼침
  const [detailImg, setDetailImg] = useState({ tall: false, open: false })
  const measureDetailImg = (img) => {
    if (!img?.naturalWidth) return
    const tall = img.naturalHeight / img.naturalWidth > TALL_RATIO
    // 같은 값이면 상태를 그대로 둬서 다시 그리지 않습니다(ref 콜백이 그릴 때마다 불리므로).
    setDetailImg((d) => (d.tall === tall ? d : { ...d, tall }))
  }
  const base = product.category === 'base'

  // 사진: DB 상품은 생산자가 올린 사진(gallery), 예시 상품은 대표 사진 한 장 또는 준비된 gallery
  const gallery = product.gallery?.length ? product.gallery : product.image ? [{ src: product.image, label: product.name }] : []
  // 사진은 저절로 넘어가지 않습니다. 손님이 아래 작은 사진을 눌러 바꿉니다.

  // DB 상품은 단위마다 수량·구성·kg당 가격이 따로 있습니다(detail.optionInfo).
  const info = detail.optionInfo?.[option]
  const stock = info ? info.stock : detail.stock
  const soldOut = stock <= 0
  // 한 번에 살 수 있는 최대 수량 (재고와 상품별 구매 제한 중 작은 값)
  const maxQty = Math.min(stock, detail.maxQty ?? Infinity)
  const unitPrice = detail.optionPrices[option] ?? (option === product.unit ? product.price : undefined)
  const description = [product.description].flat().filter(Boolean)

  const points = [
    { label: '맛', value: detail.taste },
    { label: '재배', value: detail.cultivation },
    { label: '수확·선별', value: detail.harvest },
  ].filter((p) => has(p.value))

  const sections = [
    {
      id: 'desc',
      label: '상품 설명',
      show:
        description.length ||
        points.length ||
        has(detail.dishes) ||
        has(product.sellerNote) ||
        has(product.detailImage) ||
        has(detail.blocks),
    },
    { id: 'farm', label: '농가 이야기', show: hasStory(farmer) },
    { id: 'shipping', label: '배송·보관', show: true },
    { id: 'notice', label: '상품 정보', show: true },
    { id: 'guide', label: '구매 안내', show: true },
    { id: 'review', label: '구매 후기', show: true },
    { id: 'qna', label: '상품 문의', show: true },
  ].filter((s) => s.show)
  const [active, setActive] = useState(sections[0].id)

  // 스크롤 위치에 맞춰 섹션 이동 메뉴의 현재 항목을 표시합니다.
  // 메뉴는 칸 두 개를 하나로 묶기도 해서(배송·보관, 상품 정보) 묶인 칸은 data-nav로 메뉴 항목을 알려 줍니다.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.dataset.nav ?? e.target.id)),
      { rootMargin: '-35% 0px -60% 0px' },
    )
    document.querySelectorAll('.detail-sec[id]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  const router = useRouter()
  const cart = useCart()
  // 판매 단위 가격이 아직 정해지지 않았으면 담거나 살 수 없습니다.
  const canBuy = () => {
    if (unitPrice) return true
    showToast(`${option} 판매 단위는 가격이 아직 정해지지 않았어요.`)
    return false
  }
  const addToCart = (e) => {
    if (!canBuy()) return
    cart.add({ productId: product.id, option, qty })
    flyToCart(e?.currentTarget, document.querySelector('.detail__media img')) // 큰 사진이 장바구니로 스르륵
    showToast(`${product.name} ${option} ${qty}개를 장바구니에 담았어요.`)
  }
  const buyNow = () => {
    if (!canBuy()) return
    const query = new URLSearchParams({ buy: product.id, option, qty: String(qty) })
    router.push(`/order?${query}`)
  }

  useEffect(() => {
    if (preview) return
    const target = document.querySelector('.pdp .detail__actions')
    if (!target) return
    const observer = new IntersectionObserver(([e]) => setBuyBar(!e.isIntersecting && e.boundingClientRect.top < 0))
    observer.observe(target)
    return () => observer.disconnect()
  }, [preview])

  // 가공식품은 산지 대신 식품 유형(음료베이스 등)을 제목 위에 둡니다. 원산지는 아래 요약 표에 있습니다.
  const eyebrow = base ? detail.foodType : product.origin

  // 가격 아래 요약 표(컬리처럼 한 줄에 이름 · 값 · 작은 안내): 사기 전에 확인할 것만 둡니다.
  // 맛·재배·수확 같은 긴 설명은 '상품 설명' 맨 위 칸에 있습니다. 값이 없는 줄은 뺍니다.
  const rules = shipping ?? SHIPPING_RULES
  const closedDays = closedDaysLabel(rules.shipWeekdays)
  // 가격 아래 요약은 쇼핑몰에서 흔히 보는 네 줄(배송·배송비·생산자·원산지)만 둡니다.
  // 보관·소비기한·등급·품종·도정일 같은 나머지는 아래 '상품정보 고시' 표와 상품 설명에 있습니다.
  // (항목을 길게 나열하면 'AI가 만든 화면' 같다는 피드백으로 줄였습니다)
  const specs = [
    {
      label: '배송',
      value: `택배 · ${hourLabel(rules.cutoffHour)} 전 주문 당일 발송${closedDays ? ` (${closedDays} 발송 없음)` : ''}`,
    },
    { label: '배송비', value: shippingFeeLabel(rules).replace(/^배송비 /, '') },
    // 가공식품은 제조원(고시의 생산자), 농산물은 농가 이름. 농가 한마디는 '농가 이야기'에 있습니다.
    base ? { label: '제조원', value: detail.producer } : { label: '생산자', value: farmer?.name ?? product.maker },
    // 가공식품은 만든 곳이 아니라 원재료의 원산지입니다.
    { label: '원산지', value: product.origin },
  ].filter((s) => (typeof s.value === 'string' ? known(s.value) : s.value))

  // 후기 수·평균은 전체 공개 후기 기준(reviewStats, 상품 카드와 같은 값). 미리보기처럼 없으면 받은 후기로 셉니다.
  const reviewCount = reviewStats?.count ?? reviews.length
  const average = (reviewStats?.rating ?? averageRating(reviews.reduce((sum, r) => sum + r.rating, 0), reviews.length)).toFixed(1)

  // pdp: 상세 화면 전용 스타일(pdp.css)의 범위. 맨 위 요소마다 붙여, 다른 화면의 .btn·.chip 등은 그대로 둡니다.
  // (감싸는 div를 두지 않는 것은 main > section 구조를 그대로 두기 위해서입니다.)
  const page = (
    <>
      <section className="pdp section detail">
        <div className="container">
          <nav className="breadcrumb" aria-label="현재 위치">
            <Link href="/">홈</Link> / <Link href="/products">상품</Link> / <span>{product.name}</span>
          </nav>

          {/* 사진이 하나도 없으면 사진 칸을 그리지 않고 구매 정보만 한 줄로 둡니다. */}
          <div className={`detail__grid ${gallery.length ? '' : 'detail__grid--solo'}`}>
            {/* ---------- 제목: 왼쪽 위(사진 위). 오른쪽 구매 정보는 가격부터 ---------- */}
            <div className="detail__head">
              {!gallery.length && product.stamp && <p className="detail__stamp detail__stamp--inline">{product.stamp}</p>}
              {known(eyebrow) && <p className="eyebrow">{eyebrow}</p>}
              {/* 단위는 바로 아래 가격(… / 1.9kg)에 있으므로 제목에는 이름만 둡니다. */}
              <h1>{product.name}</h1>
              {product.summary && <p className="detail__summary">{product.summary}</p>}
              {product.tags.length > 0 && (
                <ul className="tags">
                  {product.tags.map((t) => (
                    <li key={t}>#{t}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* ---------- 사진 ---------- */}
            {gallery.length > 0 && (
            <div className="gallery">
              <div className="detail__media">
                {gallery[shot] && (
                  <img
                    key={gallery[shot].src}
                    className="gallery__fade"
                    src={gallery[shot].src}
                    alt={`${product.name} ${gallery[shot].label}`.trim()}
                  />
                )}
                {product.stamp && <p className="detail__stamp">{product.stamp}</p>}
                {soldOut && <p className="detail__soldout">품절</p>}
              </div>
              {gallery.length > 1 && (
                <div className="gallery__thumbs">
                  {gallery.map((g, i) => (
                    <button
                      key={g.src}
                      type="button"
                      className={`gallery__thumb ${shot === i ? 'is-active' : ''}`}
                      aria-pressed={shot === i}
                      onClick={() => setShot(i)}
                      aria-label={`${g.label || `${i + 1}번째`} 사진 보기`}
                    >
                      <img src={g.src} alt="" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* ---------- 구매 ---------- */}
            <div className="detail__info">
              {/* 가격과 그 밑의 안내(kg당·시세·갱신일)는 한 묶음으로, 구분선은 묶음 아래 한 줄만 긋습니다. */}
              <div className="detail__pricebox">
                <p className="detail__price">
                  {formatPrice(unitPrice ?? product.price)} <small>/ {unitPrice ? option : product.unit}</small>
                </p>
                {info?.perUnit && <p className="detail__price-sub">{info.perUnit}</p>}
                {/* 시세 비교: KAMIS 소매가. 기준일·출처·단위를 반드시 함께 보여 줍니다(표시광고법). */}
                {market && (
                  <p className="detail__market">
                    <span>시장 소매가 참고</span>
                    {product.produceItem} {market.unit}
                    {market.grade ? `(${market.grade})` : ''} {formatPrice(market.price)} · {market.source} {market.date} 기준
                  </p>
                )}
                {/* 당도 성적서: 판매자가 결과지를 올려 저장했을 때만 (src/lib/catalog/brix.js) */}
                {brix && (
                  <p className="detail__brix">
                    <span>당도 {brix.brix} Brix</span>
                    {' · '}
                    {brix.measuredOn} {brix.agency} 측정 · {BRIX_BASIS}
                    {brix.sampleNote ? ` (시료: ${brix.sampleNote})` : ''}
                  </p>
                )}
              </div>

              {specs.length > 0 && (
                <dl className="detail__meta detail__specs">
                  {specs.map((s) => (
                    <div key={s.label}>
                      <dt>{s.label}</dt>
                      <dd>
                        {s.value}
                        {s.sub && <small>{s.sub}</small>}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {/* 고를 판매 단위가 하나뿐인 상품(농축액 등)은 수량만 고릅니다. */}
              {product.options.length > 1 && (
                <div className="detail__options">
                  <span className="detail__label">판매 단위</span>
                  <div className="chips" role="group" aria-label="판매 단위">
                    {product.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={option === o}
                        className={`chip ${option === o ? 'is-active' : ''}`}
                        onClick={() => {
                          setOption(o)
                          setQty(1)
                        }}
                      >
                        {o}
                        {detail.optionPrices[o] ? ` · ${formatPrice(detail.optionPrices[o])}` : ''}
                        {detail.optionInfo?.[o]?.stock === 0 ? ' (품절)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="detail__options">
                <span className="detail__label">수량</span>
                <div className="qty-row">
                  <div className="qty">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="수량 줄이기" disabled={soldOut}>−</button>
                    <span aria-live="polite">{qty}</span>
                    <button type="button" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label="수량 늘리기" disabled={soldOut || qty >= maxQty}>+</button>
                  </div>
                  <p className="detail__stock">
                    {soldOut
                      ? '현재 품절입니다'
                      : stock <= 5
                        ? `남은 수량 ${stock}개`
                        : detail.maxQty
                          ? `1~${detail.maxQty}개까지 주문할 수 있어요`
                          : '구매 가능'}
                  </p>
                </div>
              </div>

              {unitPrice > 0 && (
                <div className="detail__total">
                  <span>총 상품 금액</span>
                  <strong>{formatPrice(unitPrice * qty)}</strong>
                </div>
              )}

              <div className="detail__actions">
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={soldOut || preview}
                  onClick={addToCart}
                >
                  장바구니 담기
                </button>
                <WishButton productId={product.id} name={product.name} variant="labeled" disabled={preview} />
                <button type="button" className="btn btn--primary" disabled={soldOut || !ORDERING_OPEN || preview} onClick={buyNow}>
                  {soldOut ? '품절' : ORDERING_OPEN ? '바로 구매' : '결제 준비 중'}
                </button>
              </div>
              {!ORDERING_OPEN && !soldOut && (
                <p className="detail__buy-note">
                  장바구니에 담아 둘 수 있어요. 주문은 결제 기능이 연결되면 열려요. 궁금한 점은 아래 문의로 남겨 주세요.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- 섹션 이동 메뉴 ---------- */}
      <nav className="pdp detail-nav" aria-label="상세 정보 바로가기">
        <div className="container detail-nav__inner">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className={`detail-nav__link ${active === s.id ? 'is-active' : ''}`}>
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="pdp container detail-body">
        {/* ---------- 상품 설명 ---------- */}
        {sections.some((s) => s.id === 'desc') && (
          <section id="desc" className="detail-sec">
            <h2 className="detail-sec__title">상품 설명</h2>
            {/* 긴 상세 이미지(세로 수만 px)는 앞부분만 보이고 '펼쳐 보기'로 엽니다. */}
            {product.detailImage && (
              <div className={`detail-long ${detailImg.tall && !detailImg.open ? 'is-folded' : ''}`}>
                <img
                  ref={(img) => img?.complete && measureDetailImg(img)}
                  onLoad={(e) => measureDetailImg(e.currentTarget)}
                  className="detail-sec__image"
                  src={product.detailImage}
                  alt={`${product.name} 소개`}
                  loading="lazy"
                />
                {detailImg.tall && (
                  <button
                    type="button"
                    className="btn btn--outline detail-long__toggle"
                    aria-expanded={detailImg.open}
                    onClick={() => {
                      // 접을 때는 상품 설명 맨 위로 돌아갑니다(접힌 뒤 화면이 엉뚱한 곳에 남지 않게).
                      if (detailImg.open) document.getElementById('desc')?.scrollIntoView()
                      setDetailImg((d) => ({ ...d, open: !d.open }))
                    }}
                  >
                    {detailImg.open ? '상세 정보 접기 ↑' : '상세 정보 펼쳐 보기 ↓'}
                  </button>
                )}
              </div>
            )}
            {/* 순서: 맛·재배·수확 칸 → 사진·글 블록 → 요리 → 생산자 말·보관 팁.
                소개 글(description)은 맛·수확 칸·사진 카드와 같은 말을 되풀이해, 둘 다 없는 상품에서만 보여 줍니다. */}
            {points.length > 0 && (
              <ul className="points">
                {points.map((p) => (
                  <li key={p.label}>
                    <strong>{p.label}</strong>
                    <p>{p.value}</p>
                  </li>
                ))}
              </ul>
            )}

            {description.length > 0 && !points.length && !has(detail.blocks) && (
              <div className="desc-text">
                {description.map((p) => (
                  <p key={p} className="detail-sec__lead">
                    {p}
                  </p>
                ))}
              </div>
            )}

            {/* 생산자가 올린 사진·글 블록. 블록마다 제목 → 사진 → 글 순서로 세로로 쌓습니다.
                사진은 자르지 않고 원래 비율 그대로(글자가 든 상세이미지도 읽히게), 없는 칸은 그리지 않습니다.
                긴 글은 두 문장씩 문단으로 나눠 읽기 쉽게 합니다(paragraphs). */}
            {has(detail.blocks) && (
              <div className="detail-blocks">
                {detail.blocks.map((b, i) => (
                  <figure key={i} className="detail-block">
                    {b.title && <h3>{b.title}</h3>}
                    {b.image && <img src={b.image} alt={b.title || `${product.name} 사진 ${i + 1}`} loading="lazy" />}
                    {b.text && (
                      <figcaption>
                        {paragraphs(b.text).map((t, k) => (
                          <p key={k}>{t}</p>
                        ))}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}

            {/* 요리: 저장된 레시피가 있는 요리는 이름·난이도·시간·한 줄 소개 카드로, 없는 요리는 아래 한 줄로.
                실제 상품에서만 눌러서 레시피를 엽니다(미리보기에는 열 레시피가 없음). */}
            {has(detail.dishes) && <DishRecipes dishes={detail.dishes} cards={detail.recipeCards ?? []} onOpen={product.fromDb ? setRecipe : null} />}

            {/* 생산자가 전하는 말. 보관 팁은 아래 '소비기한 · 보관' 칸에 있습니다. */}
            {has(product.sellerNote) && (
              <div className="desc-blocks">
                <div className="desc-block desc-block--note">
                  <h3>생산자가 전하는 말</h3>
                  <p>{product.sellerNote}</p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ---------- 농가 이야기 ---------- */}
        {hasStory(farmer) && (
          <section id="farm" className="detail-sec">
            <h2 className="detail-sec__title">농가 이야기</h2>
            {/* 같은 사진이 상품 설명에 이미 있으면 여기서는 글만 보여 줍니다. */}
            <FarmerStory farmer={farmer} hidePhoto={Boolean(detail.blocks?.some((b) => b.image === farmer.image))} />
          </section>
        )}

        {/* ---------- 배송 안내 ---------- */}
        <section id="shipping" className="detail-sec">
          <h2 className="detail-sec__title">배송 안내</h2>
          <ShippingSchedule rules={shipping} />
        </section>

        {/* ---------- 소비기한·보관 ---------- */}
        {hasShelfInfo(detail, product) && (
          <section id="shelf" className="detail-sec" data-nav="shipping">
            <h2 className="detail-sec__title">소비기한 · 보관</h2>
            <ShelfLife detail={detail} rules={shipping} tip={has(product.storage) ? product.storage : ''} />
          </section>
        )}

        {/* ---------- 상품정보 고시 ---------- */}
        <section id="notice" className="detail-sec">
          <h2 className="detail-sec__title">상품정보 제공 고시</h2>
          <ProductNotice product={product} detail={detail} farmer={farmer} seller={seller} />
        </section>

        {/* ---------- 판매자 신원정보 (전자상거래법 제20조) ---------- */}
        <section id="seller" className="detail-sec" data-nav="notice">
          <h2 className="detail-sec__title">판매자 정보</h2>
          <SellerIdentity farmer={farmer} seller={seller} />
        </section>

        {/* ---------- 구매 안내: 진행 단계 · 취소·교환·반품 · 자주 묻는 질문 · 상담 ---------- */}
        <section id="guide" className="detail-sec">
          <h2 className="detail-sec__title">구매 안내</h2>
          <PurchaseGuide rules={rules} phone={seller?.contactPhone || company.phone} preview={preview} />
        </section>

        {/* ---------- 구매 후기 (reviews 테이블) ---------- */}
        <section id="review" className="detail-sec">
          <h2 className="detail-sec__title">
            구매 후기 <small>{reviewCount}</small>
          </h2>
          {reviews.length === 0 ? (
            <p className="detail-sec__muted">아직 구매 후기가 없어요. 구매하신 분이 구매 후기를 남기면 여기에 보여요.</p>
          ) : (
            <>
              <div className="review-summary">
                <p className="review-summary__score">
                  <span aria-hidden="true">★</span> {average}
                </p>
                <p className="detail-sec__muted">구매하신 분만 구매 후기를 쓸 수 있어요. (마이페이지 → 구매 후기)</p>
              </div>
              <ul className="reviews">
                {reviews.map((r) => (
                  <li key={r.id} className={`review ${r.images?.[0] ? '' : 'review--text'}`}>
                    {r.images?.[0] && (
                      <a href={r.images[0]} target="_blank" rel="noreferrer" aria-label="구매 후기 사진 크게 보기">
                        <img className="review__photo" src={r.images[0]} alt="구매 후기 사진" loading="lazy" />
                      </a>
                    )}
                    <div>
                      <p className="review__meta">
                        <span className="review__stars" aria-label={`별점 ${r.rating}점`}>
                          {'★'.repeat(r.rating)}
                          {'☆'.repeat(5 - r.rating)}
                        </span>
                        {[r.author, r.option, formatDate(r.created_at)].filter(Boolean).join(' · ')}
                      </p>
                      {r.body && <p className="review__body">{r.body}</p>}
                      {r.images?.length > 1 && (
                        <p className="review__more">
                          {r.images.slice(1).map((src, i) => (
                            <a key={src} href={src} target="_blank" rel="noreferrer" aria-label={`구매 후기 사진 ${i + 2} 크게 보기`}>
                              <img src={src} alt="" loading="lazy" />
                            </a>
                          ))}
                        </p>
                      )}
                      {r.seller_reply && (
                        <div className="review__reply">
                          <strong>판매자 답글</strong>
                          <p>{r.seller_reply}</p>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* ---------- 문의 (inquiries 테이블, 판매자가 답변) ---------- */}
        <section id="qna" className="detail-sec">
          <ProductQna productId={product.id} productName={product.name} preview={preview} />
        </section>
      </div>

      {related.length > 0 && (
        <section className="pdp section section--tint">
          <div className="container">
            <div className="section__head">
              <h2>함께 보면 좋은 상품</h2>
            </div>
            <div className="product-grid hm-cards">
              {related.map((p) => (
                <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
              ))}
            </div>
          </div>
        </section>
      )}

      {recipe && (
        <RecipeDialog
          key={recipe}
          slug={product.id}
          title={recipe}
          preset={preview ? previewRecipes.find((r) => r.title === recipe) : undefined}
          onClose={() => setRecipe(null)}
        />
      )}

      {/* 휴대폰 하단 고정 구매 바 (CSS에서 좁은 화면에만 보임) */}
      {!preview && (
        <div className={`pdp pdp-buybar ${buyBar ? 'is-on' : ''}`} aria-hidden={!buyBar}>
          <div className="pdp-buybar__price">
            <small>{option}</small>
            <strong>{formatPrice((unitPrice ?? product.price) * qty)}</strong>
          </div>
          <button type="button" className="btn btn--outline" disabled={soldOut} onClick={addToCart} tabIndex={buyBar ? 0 : -1}>
            담기
          </button>
          <button type="button" className="btn btn--primary" disabled={soldOut || !ORDERING_OPEN} onClick={buyNow} tabIndex={buyBar ? 0 : -1}>
            {soldOut ? '품절' : '바로 구매'}
          </button>
        </div>
      )}

      {toast && (
        <div className="pdp toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
  if (!preview) return page

  // 미리보기: 섹션 이동(#desc 등)은 미리보기 안에서만 움직이고(주소 그대로), 다른 화면·전화 링크는 막습니다.
  const stayHere = (e) => {
    const link = e.target.closest?.('a[href]')
    if (!link) return
    e.preventDefault()
    const hash = link.getAttribute('href')
    if (hash.startsWith('#')) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }
  return (
    <div className="detail-preview" onClickCapture={stayHere}>
      {page}
    </div>
  )
}
