import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatPrice, getProduct, products } from '../data/products.js'
import { farmers } from '../data/farmers.js'
import ProductCard from '../components/ProductCard.jsx'
import NotFound from './NotFound.jsx'

const TABS = [
  { id: 'desc', label: '상품 설명' },
  { id: 'storage', label: '보관 방법' },
  { id: 'delivery', label: '배송 안내' },
]

export default function ProductDetail() {
  const { id } = useParams()
  const product = getProduct(id)
  // 상품이 바뀌면 옵션·수량을 초기화하기 위해 key로 다시 마운트합니다.
  if (!product) return <NotFound />
  return <Detail key={product.id} product={product} />
}

function Detail({ product }) {
  const [option, setOption] = useState(product.options[0])
  const [qty, setQty] = useState(1)
  const [tab, setTab] = useState('desc')
  const [toast, setToast] = useState('')

  const farmer = farmers.find((f) => f.crops.includes(product.id))
  const related = products.filter((p) => p.id !== product.id).slice(0, 4)

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  return (
    <>
      <section className="section detail">
        <div className="container">
          <nav className="breadcrumb" aria-label="현재 위치">
            <Link to="/">홈</Link> / <Link to="/products">상품</Link> / <span>{product.name}</span>
          </nav>

          <div className="detail__grid">
            <div className="detail__visual" style={{ background: product.tone }}>
              <span>{product.emoji}</span>
              <p className="detail__stamp">윤주 계약재배</p>
            </div>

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

              <dl className="detail__meta">
                <div><dt>산지</dt><dd>{product.origin}</dd></div>
                <div><dt>제철</dt><dd>{product.season}</dd></div>
                <div><dt>배송</dt><dd>산지 직송 · 2~3일 이내 도착</dd></div>
              </dl>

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

              <div className="detail__options">
                <span className="detail__label">수량</span>
                <div className="qty">
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="수량 줄이기">−</button>
                  <span aria-live="polite">{qty}</span>
                  <button type="button" onClick={() => setQty((q) => q + 1)} aria-label="수량 늘리기">+</button>
                </div>
              </div>

              <div className="detail__actions">
                <button type="button" className="btn btn--outline" onClick={() => showToast(`${product.name} ${option} ${qty}개를 장바구니에 담았어요.`)}>
                  장바구니
                </button>
                <button type="button" className="btn btn--primary" onClick={() => showToast('결제 기능은 준비 중입니다.')}>
                  바로 구매
                </button>
              </div>
            </div>
          </div>

          <div className="tabs">
            <div className="tabs__list" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={`tabs__tab ${tab === t.id ? 'is-active' : ''}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="tabs__panel" role="tabpanel">
              {tab === 'desc' && <p>{product.description}</p>}
              {tab === 'storage' && <p>{product.storage}</p>}
              {tab === 'delivery' && (
                <ul className="bullet">
                  <li>산지에서 수확·선별 후 바로 발송합니다.</li>
                  <li>신선식품 특성상 단순 변심에 의한 반품은 어려운 점 양해 부탁드립니다.</li>
                  <li>상품에 문제가 있다면 수령 후 24시간 이내 고객센터로 연락해주세요.</li>
                </ul>
              )}
            </div>
          </div>

          {farmer && (
            <Link to="/people" className="farmer-strip">
              <span className="farmer-strip__avatar">{farmer.emoji}</span>
              <div>
                <p className="farmer-strip__label">이 상품을 키운 사람</p>
                <p className="farmer-strip__name">
                  {farmer.name} · {farmer.region}
                </p>
                <p className="farmer-strip__quote">“{farmer.quote}”</p>
              </div>
            </Link>
          )}
        </div>
      </section>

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
