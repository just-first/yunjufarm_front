'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatPrice, products } from '@/data/products.js'
import { useCart } from '@/components/cart.js'
import WishButton from '@/components/WishButton.jsx'
import { company } from '@/data/company.js'
import ProductCard from '@/components/ProductCard.jsx'
import { openChat } from '@/components/chat.js'
import Placeholder, { Tbd } from '@/components/Placeholder.jsx'
import FarmerStory from './FarmerStory.jsx'
import ShippingSchedule from './ShippingSchedule.jsx'
import ProductNotice from './ProductNotice.jsx'
import SellerIdentity from './SellerIdentity.jsx'

const SECTIONS = [
  { id: 'desc', label: '상품 설명' },
  { id: 'farm', label: '농가 이야기' },
  { id: 'shipping', label: '배송·소비기한' },
  { id: 'notice', label: '상품정보 고시' },
  { id: 'seller', label: '판매자 정보' },
  { id: 'review', label: '후기' },
  { id: 'qna', label: '문의' },
]

// 갤러리 첫 장은 실제 상품 사진, 나머지는 사진이 준비되면 교체할 자리입니다.
const EXTRA_SHOTS = ['단면·속살', '포장 상태', '크기 비교']

export default function ProductDetailView({ product, detail, farmer }) {
  const [option, setOption] = useState(product.options.includes(product.unit) ? product.unit : product.options[0])
  const [qty, setQty] = useState(1)
  const [shot, setShot] = useState(0)
  const [active, setActive] = useState(SECTIONS[0].id)
  const [toast, setToast] = useState('')

  // 사진이 여러 장 준비된 상품(gallery)은 5초마다 다음 사진으로 넘깁니다. 마우스를 올리면 멈춥니다.
  const gallery = product.gallery?.length > 1 ? product.gallery : null
  const [galleryHover, setGalleryHover] = useState(false)
  useEffect(() => {
    if (!gallery || galleryHover || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setShot((s) => (s + 1) % gallery.length), 5000)
    return () => clearTimeout(timer)
  }, [gallery, galleryHover, shot])

  const soldOut = detail.stock <= 0
  // 한 번에 살 수 있는 최대 수량 (재고와 상품별 구매 제한 중 작은 값)
  const maxQty = Math.min(detail.stock, detail.maxQty ?? Infinity)
  const unitPrice = option === product.unit ? product.price : detail.optionPrices[option]
  const related = products.filter((p) => p.id !== product.id).slice(0, 4)

  // 스크롤 위치에 맞춰 섹션 이동 메뉴의 현재 항목을 표시합니다.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-35% 0px -60% 0px' },
    )
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  const router = useRouter()
  const cart = useCart()
  // 옵션 가격이 아직 정해지지 않았으면 담거나 살 수 없습니다.
  const canBuy = () => {
    if (unitPrice) return true
    showToast(`${option} 옵션은 가격이 아직 정해지지 않았어요.`)
    return false
  }
  const addToCart = () => {
    if (!canBuy()) return
    cart.add({ productId: product.id, option, qty })
    showToast(`${product.name} ${option} ${qty}개를 장바구니에 담았어요.`)
  }
  const buyNow = () => {
    if (!canBuy()) return
    const query = new URLSearchParams({ buy: product.id, option, qty: String(qty) })
    router.push(`/order?${query}`)
  }

  // PRD: 모든 상품에 같은 자리, 같은 순서로 보여주는 고정 항목
  const specs = [
    { label: '산지', value: product.origin },
    { label: '수확일', value: detail.harvest },
    { label: '맛', value: detail.taste },
    { label: '보관법', value: `${detail.storageType} · ${detail.storageTemp}` },
    { label: '재배 방식', value: detail.cultivation },
    {
      label: '생산자',
      value: farmer ? `${farmer.name} — ${farmer.quote}` : (product.maker ?? <Tbd>생산자 한 줄 소개</Tbd>),
    },
  ]

  return (
    <>
      <section className="section detail">
        <div className="container">
          <nav className="breadcrumb" aria-label="현재 위치">
            <Link href="/">홈</Link> / <Link href="/products">상품</Link> / <span>{product.name}</span>
          </nav>

          <div className="detail__grid">
            {/* ---------- 사진 ---------- */}
            <div className="gallery" onMouseEnter={() => setGalleryHover(true)} onMouseLeave={() => setGalleryHover(false)}>
              <div className="detail__media">
                {gallery ? (
                  <img key={gallery[shot].src} className="gallery__fade" src={gallery[shot].src} alt={`${product.name} ${gallery[shot].label}`} />
                ) : shot === 0 ? (
                  <img src={product.image} alt={product.name} />
                ) : (
                  <Placeholder label={`${product.name} ${EXTRA_SHOTS[shot - 1]}`} size="1200×1200" ratio="1" />
                )}
                <p className="detail__stamp">{product.stamp ?? '생산자 직접 등록'}</p>
                {soldOut && <p className="detail__soldout">품절</p>}
              </div>
              <div className="gallery__thumbs">
                {gallery
                  ? gallery.map((g, i) => (
                      <button
                        key={g.src}
                        type="button"
                        className={`gallery__thumb ${shot === i ? 'is-active' : ''}`}
                        onClick={() => setShot(i)}
                        aria-label={`${g.label} 사진 보기`}
                      >
                        <img src={g.src} alt="" />
                      </button>
                    ))
                  : [product.name, ...EXTRA_SHOTS].map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        className={`gallery__thumb ${shot === i ? 'is-active' : ''}`}
                        onClick={() => setShot(i)}
                        aria-label={`${label} 사진 보기`}
                      >
                        {i === 0 ? <img src={product.image} alt="" /> : <Placeholder label={label} ratio="1" />}
                      </button>
                    ))}
              </div>
            </div>

            {/* ---------- 구매 ---------- */}
            <div className="detail__info">
              <p className="eyebrow">{product.origin}</p>
              <h1>{product.name}</h1>
              <p className="detail__summary">{product.summary}</p>
              <ul className="tags">
                {product.tags.map((t) => (
                  <li key={t}>#{t}</li>
                ))}
              </ul>

              <p className="detail__price">
                {formatPrice(product.price)} <small>/ {product.unit} 기준</small>
              </p>
              <p className="detail__price-note">판매자 입력 가격 · 갱신일 {detail.priceUpdatedAt}</p>

              <dl className="detail__meta detail__specs">
                {specs.map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>

              <a href="#shipping" className="detail__shelf">
                <span>소비기한</span>
                수령 후 {detail.storageType} <strong>{detail.shelfLifeDays}일</strong> 이내 · 배송 일정 보기 →
              </a>

              {/* 고를 옵션이 하나뿐인 상품(농축액 등)은 수량만 고릅니다. */}
              {product.options.length > 1 && (
                <div className="detail__options">
                  <span className="detail__label">중량 / 수량</span>
                  <div className="chips">
                    {product.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        className={`chip ${option === o ? 'is-active' : ''}`}
                        onClick={() => setOption(o)}
                      >
                        {o}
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
                      : detail.stock <= 5
                        ? `남은 수량 ${detail.stock}개`
                        : detail.maxQty
                          ? `1~${detail.maxQty}개까지 주문할 수 있어요`
                          : '구매 가능'}
                  </p>
                </div>
              </div>

              <div className="detail__total">
                <span>총 상품 금액</span>
                <strong>{unitPrice ? formatPrice(unitPrice * qty) : <Tbd>{option} 옵션 가격</Tbd>}</strong>
              </div>

              <div className="detail__actions">
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={soldOut}
                  onClick={addToCart}
                >
                  장바구니
                </button>
                <WishButton productId={product.id} name={product.name} variant="labeled" />
                <button type="button" className="btn btn--primary" disabled={soldOut} onClick={buyNow}>
                  {soldOut ? '품절' : '바로 구매'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- 섹션 이동 메뉴 ---------- */}
      <nav className="detail-nav" aria-label="상세 정보 바로가기">
        <div className="container detail-nav__inner">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className={`detail-nav__link ${active === s.id ? 'is-active' : ''}`}>
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="container detail-body">
        {/* ---------- 상품 설명 ---------- */}
        <section id="desc" className="detail-sec">
          <h2 className="detail-sec__title">상품 설명</h2>
          {product.detailImage ? (
            <img className="detail-sec__image" src={product.detailImage} alt={`${product.name} 소개`} loading="lazy" />
          ) : (
            <Placeholder label="상세 대표 이미지" size="1200×600" ratio="2 / 1" />
          )}
          <p className="detail-sec__lead">{product.description}</p>

          <ul className="points">
            <li>
              <Placeholder label="아이콘" ratio="1" className="points__icon" />
              <strong>맛</strong>
              <p>{detail.taste}</p>
            </li>
            <li>
              <Placeholder label="아이콘" ratio="1" className="points__icon" />
              <strong>재배</strong>
              <p>{detail.cultivation}</p>
            </li>
            <li>
              <Placeholder label="아이콘" ratio="1" className="points__icon" />
              <strong>수확·선별</strong>
              <p>{detail.harvest}</p>
            </li>
          </ul>

          <div className="detail-sec__split">
            <Placeholder label="고르는 법·손질법 이미지" size="800×600" />
            <div>
              <h3>이렇게 드셔보세요</h3>
              <ul className="dishes">
                {detail.dishes.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
              <p className="detail-sec__muted">
                <Tbd>추천 레시피 · 손질법 설명</Tbd>
              </p>
            </div>
          </div>
        </section>

        {/* ---------- 농가 이야기 ---------- */}
        <section id="farm" className="detail-sec">
          <h2 className="detail-sec__title">농가 이야기</h2>
          <FarmerStory farmer={farmer} product={product} />
        </section>

        {/* ---------- 배송·소비기한 ---------- */}
        <section id="shipping" className="detail-sec">
          <h2 className="detail-sec__title">배송 · 소비기한</h2>
          <ShippingSchedule detail={detail} />
          <ul className="bullet detail-sec__muted">
            <li>신선식품 특성상 단순 변심에 의한 교환·반품은 어려운 점 양해 부탁드립니다.</li>
            <li>상품에 문제가 있다면 수령 후 24시간 이내 사진과 함께 고객센터로 연락해주세요.</li>
          </ul>
        </section>

        {/* ---------- 상품정보 고시 ---------- */}
        <section id="notice" className="detail-sec">
          <h2 className="detail-sec__title">상품정보 제공 고시</h2>
          <ProductNotice product={product} detail={detail} farmer={farmer} />
        </section>

        {/* ---------- 판매자 신원정보 (전자상거래법 제20조) ---------- */}
        <section id="seller" className="detail-sec">
          <h2 className="detail-sec__title">판매자 정보</h2>
          <SellerIdentity farmer={farmer} />
        </section>

        {/* ---------- 후기 (연동 예정) ---------- */}
        <section id="review" className="detail-sec">
          <h2 className="detail-sec__title">
            구매 후기 <small>0</small>
          </h2>
          <div className="review-summary">
            <p className="review-summary__score">
              <span aria-hidden="true">★</span> <Tbd>평점</Tbd>
            </p>
            <p className="detail-sec__muted">후기 기능은 주문 기능 연동 후 열립니다. 아래는 후기 카드 자리입니다.</p>
          </div>
          <ul className="reviews">
            {[1, 2].map((n) => (
              <li key={n} className="review">
                <Placeholder label="후기 사진" ratio="1" className="review__photo" />
                <div>
                  <p className="review__meta">
                    <Tbd>작성자</Tbd> · <Tbd>작성일</Tbd> · <Tbd>구매 옵션</Tbd>
                  </p>
                  <p><Tbd>후기 본문</Tbd></p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- 문의 ---------- */}
        <section id="qna" className="detail-sec">
          <div className="callout">
            <div>
              <h2>{product.name}에 대해 궁금한 점이 있나요?</h2>
              <p>배송·보관·상품 문의는 AI 상담이 바로 답해드려요. 해결되지 않으면 농가로 연결합니다.</p>
            </div>
            <div className="callout__actions">
              <button type="button" className="btn btn--primary" onClick={openChat}>AI 상담으로 문의하기</button>
              <a href={`tel:${company.phone}`} className="btn btn--outline">농가에 직접 문의</a>
            </div>
          </div>
        </section>
      </div>

      <section className="section section--tint">
        <div className="container">
          <div className="section__head">
            <h2>함께 보면 좋은 상품</h2>
          </div>
          <div className="product-grid">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
