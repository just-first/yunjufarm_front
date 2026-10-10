import { Link } from 'react-router-dom'
import { products } from '../data/products.js'
import ProductCard from '../components/ProductCard.jsx'

const VALUES = [
  { icon: '🤝', title: '지역 농가와 상생', text: '계약재배로 농가에는 안정적인 판로를, 소비자에게는 믿을 수 있는 먹거리를.' },
  { icon: '🌾', title: '내 지역에서 자란 농산물', text: '충남에서 재배된 친환경 농산물을 가공·유통·판매합니다.' },
  { icon: '🚚', title: '산지에서 식탁까지', text: '생산부터 유통까지 전 과정을 관리해 신선함을 그대로 전합니다.' },
]

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero__inner">
          <div className="hero__text">
            <p className="eyebrow">충남 로컬푸드 전문기업</p>
            <h1>
              자연을 담은
              <br />
              <em>건강한 약속</em>
            </h1>
            <p className="hero__desc">
              매 계절 가장 좋은 농산물을 위해 농가와 손잡고 키웁니다.
              <br />
              윤주가 정직하게 전해드릴게요.
            </p>
            <div className="hero__actions">
              <Link to="/products" className="btn btn--primary">
                제철 상품 보기
              </Link>
              <Link to="/about" className="btn btn--ghost">
                윤주 이야기
              </Link>
            </div>
          </div>
          <div className="hero__art" aria-hidden="true">
            <div className="hero__basket">
              {['🥬', '🍐', '🥔', '🍎', '🍠', '🌿', '🍓'].map((e, i) => (
                <span key={i} className={`hero__item hero__item--${i}`}>
                  {e}
                </span>
              ))}
            </div>
          </div>
        </div>
        <svg className="hero__wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 40c240 40 480 40 720 20s480-40 720-10v30H0z" />
        </svg>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">Values</p>
            <h2>지속가능한 농업, 함께하는 성장</h2>
          </div>
          <div className="values">
            {VALUES.map((v) => (
              <article key={v.title} className="value-card">
                <span className="value-card__icon">{v.icon}</span>
                <h3>{v.title}</h3>
                <p>{v.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container">
          <div className="section__head section__head--row">
            <div>
              <p className="eyebrow">Best</p>
              <h2>많이 찾는 농산물</h2>
            </div>
            <Link to="/products" className="link-more">
              전체 보기 →
            </Link>
          </div>
          <div className="product-grid">
            {products.slice(0, 8).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta">
            <div>
              <h2>우리 밭을 지키는 농부들을 만나보세요</h2>
              <p>윤주와 계약재배로 함께하는 충남의 농가 이야기</p>
            </div>
            <Link to="/people" className="btn btn--cream">
              함께하는 사람들 →
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
