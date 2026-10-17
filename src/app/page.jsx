import Link from 'next/link'
import { products } from '@/data/products.js'
import ProductCard from '@/components/ProductCard.jsx'
import { HandshakeIcon, SproutIcon, TruckIcon } from '@/components/Icons.jsx'

const PROMISES = [
  { Icon: HandshakeIcon, title: '농가 계약재배', text: '충남 지역 농가와 계약재배로 안정적인 품질을 지킵니다.' },
  { Icon: SproutIcon, title: '내 지역 친환경 농산물', text: '충남에서 재배된 친환경 농산물만 가공·유통합니다.' },
  { Icon: TruckIcon, title: '산지 직송', text: '수확·선별 후 바로 발송해 신선함을 그대로 전합니다.' },
]

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <img className="hero__bg" src="/images/hero-field.jpg" alt="" />
        <div className="hero__inner">
          <p className="hero__eyebrow">충남 로컬푸드 전문기업 윤주</p>
          <h1>
            자연을 담은
            <br />
            건강한 약속
          </h1>
          <p className="hero__desc">
            매 계절 가장 좋은 농산물을 위해 농가와 손잡고 키웁니다.
            <br />
            산지에서 식탁까지, 윤주가 정직하게 전해드립니다.
          </p>
          <div className="hero__actions">
            <Link href="/products" className="btn btn--primary btn--lg">
              제철 상품 보기
            </Link>
            <Link href="/about" className="btn btn--light btn--lg">
              윤주 이야기
            </Link>
          </div>
        </div>
      </section>

      <section className="promise-bar">
        <div className="container promise-bar__inner">
          {PROMISES.map(({ Icon, title, text }) => (
            <div key={title} className="promise">
              <Icon className="promise__icon" />
              <div>
                <p className="promise__title">{title}</p>
                <p className="promise__text">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head section__head--row">
            <div>
              <p className="eyebrow">이번 주 추천</p>
              <h2>많이 찾는 농산물</h2>
            </div>
            <Link href="/products" className="link-more">
              전체 상품 보기 →
            </Link>
          </div>
          <div className="product-grid">
            {products.slice(0, 8).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container split">
          <div className="split__media">
            <img src="/images/market.jpg" alt="나무 상자에 담긴 신선한 채소" loading="lazy" />
          </div>
          <div className="split__text">
            <p className="eyebrow">지속가능한 농업, 함께하는 성장</p>
            <h2>농산물보다 먼저, 농가와의 상생을 생각합니다</h2>
            <p className="lead">
              윤주는 지역 농가와 계약재배를 맺어 안정적이고 지속가능한 농업 생태계를 함께 만들어 갑니다. 생산부터
              유통까지 전 과정을 관리해 누구나 안심하고 먹을 수 있는 먹거리를 전합니다.
            </p>
            <Link href="/about" className="btn btn--outline">
              기업 소개 보기
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="banner">
            <img src="/images/harvest.jpg" alt="밭에서 채소를 수확하는 모습" loading="lazy" />
            <div className="banner__text">
              <p className="eyebrow eyebrow--light">함께하는 사람들</p>
              <h2>우리 밭을 지키는 농부들을 만나보세요</h2>
              <p>윤주와 계약재배로 함께하는 충남의 농가 이야기</p>
              <Link href="/people" className="btn btn--light">
                농가 둘러보기 →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
