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
import FarmerStory from './FarmerStory.jsx'
import ShippingSchedule from './ShippingSchedule.jsx'
import ProductNotice from './ProductNotice.jsx'
import RecipeDialog from './RecipeDialog.jsx'
import SellerIdentity from './SellerIdentity.jsx'

// 상품 상세. 저장된 값만 그립니다. 값이 없는 칸·섹션은 '입력 예정' 같은 자리 표시 없이 빠집니다.
// DB 상품(product.fromDb)은 page.jsx가 src/lib/catalog/productPage.js로 만든 값을 넘깁니다.

const has = (value) => (Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '')

// 농가 이야기는 이름·지역 말고 보여 줄 값이 있을 때만 엽니다.
const hasStory = (farmer) => Boolean(farmer && (farmer.image || farmer.quote || farmer.story?.length || farmer.years))

const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })

export default function ProductDetailView({ product, detail, farmer, seller, reviews = [], related }) {
  const [option, setOption] = useState(product.options.includes(product.unit) ? product.unit : product.options[0])
  const [qty, setQty] = useState(1)
  const [shot, setShot] = useState(0)
  const [toast, setToast] = useState('')
  const [recipe, setRecipe] = useState(null) // 열려 있는 레시피의 요리 이름

  // 사진: DB 상품은 생산자가 올린 사진(gallery), 예시 상품은 대표 사진 한 장 또는 준비된 gallery
  const gallery = product.gallery?.length ? product.gallery : product.image ? [{ src: product.image, label: product.name }] : []
  const [galleryHover, setGalleryHover] = useState(false)
  useEffect(() => {
    if (gallery.length < 2 || galleryHover || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setShot((s) => (s + 1) % gallery.length), 5000)
    return () => clearTimeout(timer)
  }, [gallery.length, galleryHover, shot])

  // DB 상품은 단위마다 수량·구성·kg당 가격이 따로 있습니다(detail.optionInfo).
  const info = detail.optionInfo?.[option]
  const stock = info ? info.stock : detail.stock
  const soldOut = stock <= 0
  // 한 번에 살 수 있는 최대 수량 (재고와 상품별 구매 제한 중 작은 값)
  const maxQty = Math.min(stock, detail.maxQty ?? Infinity)
  const unitPrice = detail.optionPrices[option] ?? (option === product.unit ? product.price : undefined)
  const relatedProducts = related ?? products.filter((p) => p.id !== product.id).slice(0, 4)
  const description = [product.description].flat().filter(Boolean)
  // 장바구니·주문은 아직 src/data 예시 상품만 압니다. DB 상품은 결제 연결 때 함께 엽니다.
  const purchasable = !product.fromDb

  const points = [
    { label: '맛', value: detail.taste },
    { label: '재배', value: detail.cultivation },
    { label: '수확·선별', value: detail.harvest },
  ].filter((p) => has(p.value))

  const sections = [
    { id: 'desc', label: '상품 설명', show: description.length || points.length || has(detail.dishes) || has(product.storage) },
    { id: 'farm', label: '농가 이야기', show: hasStory(farmer) },
    { id: 'shipping', label: '배송·소비기한', show: true },
    { id: 'notice', label: '상품정보 고시', show: true },
    { id: 'seller', label: '판매자 정보', show: true },
    { id: 'review', label: '후기', show: true },
    { id: 'qna', label: '문의', show: true },
  ].filter((s) => s.show)
  const [active, setActive] = useState(sections[0].id)

  // 스크롤 위치에 맞춰 섹션 이동 메뉴의 현재 항목을 표시합니다.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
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

  // PRD: 모든 상품에 같은 자리, 같은 순서로 보여주는 고정 항목. 값이 없는 줄은 뺍니다.
  const storage = [detail.storageType, detail.storageTemp].filter(Boolean).join(' · ')
  const specs = [
    { label: '산지', value: product.origin },
    { label: '제철', value: product.season },
    { label: '단위별 구성', value: detail.quantity },
    { label: '수확', value: detail.harvest },
    { label: '맛', value: detail.taste },
    { label: '보관법', value: storage },
    { label: '재배 방식', value: detail.cultivation },
    { label: '등급', value: detail.grade },
    { label: '인증', value: detail.certification },
    {
      label: '생산자',
      value: farmer ? [farmer.name, farmer.quote].filter(Boolean).join(' — ') : product.maker,
    },
  ].filter((s) => has(s.value))

  const shelf = detail.shelfLifeDays
    ? (
        <>
          수령 후 {detail.storageType} <strong>{detail.shelfLifeDays}일</strong> 이내
        </>
      )
    : detail.consumeBy
      ? (
          <>
            소비기한 <strong>{detail.consumeBy}</strong>
          </>
        )
      : null

  const average = reviews.length ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1) : null

  return (
    <>
      <section className="section detail">
        <div className="container">
          <nav className="breadcrumb" aria-label="현재 위치">
            <Link href="/">홈</Link> / <Link href="/products">상품</Link> / <span>{product.name}</span>
          </nav>

          {/* 사진이 하나도 없으면 사진 칸을 그리지 않고 구매 정보만 한 줄로 둡니다. */}
          <div className={`detail__grid ${gallery.length ? '' : 'detail__grid--solo'}`}>
            {/* ---------- 사진 ---------- */}
            {gallery.length > 0 && (
            <div className="gallery" onMouseEnter={() => setGalleryHover(true)} onMouseLeave={() => setGalleryHover(false)}>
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
              {!gallery.length && product.stamp && <p className="detail__stamp detail__stamp--inline">{product.stamp}</p>}
              {product.origin && <p className="eyebrow">{product.origin}</p>}
              <h1>
                {product.name}
                {product.fromDb && <small className="detail__unit"> {product.unit}</small>}
              </h1>
              {product.summary && <p className="detail__summary">{product.summary}</p>}
              {product.tags.length > 0 && (
                <ul className="tags">
                  {product.tags.map((t) => (
                    <li key={t}>#{t}</li>
                  ))}
                </ul>
              )}

              <p className="detail__price">
                {formatPrice(unitPrice ?? product.price)} <small>/ {unitPrice ? option : product.unit}</small>
              </p>
              {info?.perUnit && <p className="detail__price-note">{info.perUnit}</p>}
              {detail.priceUpdatedAt && <p className="detail__price-note">판매자 입력 가격 · 갱신일 {detail.priceUpdatedAt}</p>}

              {specs.length > 0 && (
                <dl className="detail__meta detail__specs">
                  {specs.map((s) => (
                    <div key={s.label}>
                      <dt>{s.label}</dt>
                      <dd>{s.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {shelf && (
                <a href="#shipping" className="detail__shelf">
                  <span>소비기한</span>
                  {shelf} · 배송 일정 보기 →
                </a>
              )}

              {/* 고를 옵션이 하나뿐인 상품(농축액 등)은 수량만 고릅니다. */}
              {product.options.length > 1 && (
                <div className="detail__options">
                  <span className="detail__label">단위</span>
                  <div className="chips">
                    {product.options.map((o) => (
                      <button
                        key={o}
                        type="button"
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
                  disabled={soldOut || !purchasable}
                  onClick={addToCart}
                >
                  장바구니
                </button>
                <WishButton productId={product.id} name={product.name} variant="labeled" />
                <button type="button" className="btn btn--primary" disabled={soldOut || !purchasable} onClick={buyNow}>
                  {soldOut ? '품절' : '바로 구매'}
                </button>
              </div>
              {!purchasable && !soldOut && (
                <p className="detail__price-note">주문은 결제 기능이 연결되면 열려요. 궁금한 점은 아래 문의로 남겨 주세요.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- 섹션 이동 메뉴 ---------- */}
      <nav className="detail-nav" aria-label="상세 정보 바로가기">
        <div className="container detail-nav__inner">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className={`detail-nav__link ${active === s.id ? 'is-active' : ''}`}>
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="container detail-body">
        {/* ---------- 상품 설명 ---------- */}
        {sections.some((s) => s.id === 'desc') && (
          <section id="desc" className="detail-sec">
            <h2 className="detail-sec__title">상품 설명</h2>
            {product.detailImage && (
              <img className="detail-sec__image" src={product.detailImage} alt={`${product.name} 소개`} loading="lazy" />
            )}
            {description.map((p) => (
              <p key={p} className="detail-sec__lead">
                {p}
              </p>
            ))}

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

            {(has(detail.dishes) || has(product.storage)) && (
              <div>
                {has(detail.dishes) && (
                  <>
                    <h3>이렇게 드셔보세요</h3>
                    {/* DB 상품은 요리를 누르면 레시피가 열립니다. 예시 상품은 이름만 보여 줍니다. */}
                    <ul className="dishes">
                      {detail.dishes.map((d) => (
                        <li key={d}>
                          {product.fromDb ? (
                            <button type="button" className="dishes__btn" onClick={() => setRecipe(d)}>
                              {d} <span aria-hidden="true">›</span>
                            </button>
                          ) : (
                            d
                          )}
                        </li>
                      ))}
                    </ul>
                    {product.fromDb && <p className="detail-sec__muted">요리를 누르면 레시피를 볼 수 있어요.</p>}
                  </>
                )}
                {has(product.storage) && (
                  <>
                    <h3>보관 팁</h3>
                    <p className="detail-sec__muted">{product.storage}</p>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        {/* ---------- 농가 이야기 ---------- */}
        {hasStory(farmer) && (
          <section id="farm" className="detail-sec">
            <h2 className="detail-sec__title">농가 이야기</h2>
            <FarmerStory farmer={farmer} />
          </section>
        )}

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
          <ProductNotice product={product} detail={detail} farmer={farmer} seller={seller} />
        </section>

        {/* ---------- 판매자 신원정보 (전자상거래법 제20조) ---------- */}
        <section id="seller" className="detail-sec">
          <h2 className="detail-sec__title">판매자 정보</h2>
          <SellerIdentity farmer={farmer} seller={seller} />
        </section>

        {/* ---------- 후기 (reviews 테이블) ---------- */}
        <section id="review" className="detail-sec">
          <h2 className="detail-sec__title">
            구매 후기 <small>{reviews.length}</small>
          </h2>
          {reviews.length === 0 ? (
            <p className="detail-sec__muted">아직 후기가 없어요. 구매하신 분이 후기를 남기면 여기에 보여요.</p>
          ) : (
            <>
              <div className="review-summary">
                <p className="review-summary__score">
                  <span aria-hidden="true">★</span> {average}
                </p>
              </div>
              <ul className="reviews">
                {reviews.map((r) => (
                  <li key={r.id} className="review">
                    {r.images?.[0] && <img className="review__photo" src={r.images[0]} alt="후기 사진" loading="lazy" />}
                    <div>
                      <p className="review__meta">
                        {'★'.repeat(r.rating)} · {formatDate(r.created_at)}
                      </p>
                      {r.body && <p>{r.body}</p>}
                      {r.seller_reply && <p className="detail-sec__muted">판매자 답변: {r.seller_reply}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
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
              <a href={`tel:${seller?.contactPhone || company.phone}`} className="btn btn--outline">농가에 직접 문의</a>
            </div>
          </div>
        </section>
      </div>

      {relatedProducts.length > 0 && (
        <section className="section section--tint">
          <div className="container">
            <div className="section__head">
              <h2>함께 보면 좋은 상품</h2>
            </div>
            <div className="product-grid">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {recipe && <RecipeDialog key={recipe} slug={product.id} title={recipe} onClose={() => setRecipe(null)} />}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
