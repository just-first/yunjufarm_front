import { company } from '@/data/company.js'
import PageHero from '@/components/PageHero.jsx'
import ValueWheel from './ValueWheel.jsx'

// 본문은 https://yunjufarm.co.kr/content/company, /content/safefood 내용을 반영했습니다.
const STORIES = [
  {
    image: '/images/hero-field.jpg',
    alt: '줄지어 자라는 채소밭',
    title: '지속가능한 농업, 함께하는 성장',
    text: '윤주는 농산물을 판매하는 것보다 지역 농가와의 상생을 가장 중요한 가치로 생각합니다. 농가와 계약재배를 맺어 안정적이고 지속가능한 농업 생태계를 함께 만들어 가고 있습니다.',
  },
  {
    image: '/images/greenhouse.jpg',
    alt: '온실에서 자라는 상추',
    title: '자연을 담은 건강한 약속',
    text: '계약재배를 통해 생산부터 유통까지 전 과정을 관리하여, 누구나 안심하고 먹을 수 있는 먹거리 문화를 만들어 갑니다. 소비자의 일상에 작지만 확실한 변화를 주는 것이 윤주의 목표입니다.',
  },
  {
    image: '/images/market.jpg',
    alt: '나무 상자에 담긴 채소',
    title: '내가 사는 지역에서 자란 농산물',
    text: '매 계절 최고의 농산물을 공급하기 위해 농가와의 계약재배를 통해 안정적이고 지속가능한 농업 생태계를 함께 만들어가고 있습니다.',
  },
]

const BUSINESS = [
  { image: '/images/pear.jpg', title: '로컬 과일세트', text: '천안 성환 배, 명품 사과, 사과·배 혼합 세트' },
  { image: '/images/farm-orchard.jpg', title: '프리미엄 과일 농축액', text: '성환 배로 만든 100% 도라지 배즙 선물 세트' },
  { image: '/images/harvest.jpg', title: '지역상생 네트워크', text: '충남 농가와 손잡은 계약재배·로컬푸드 유통' },
]

export const metadata = {
  title: '기업 소개',
  description: '충남지역에서 재배된 친환경 농산물을 가공·유통·판매하는 로컬푸드 전문기업, 윤주를 소개합니다.',
}

export default function AboutPage() {
  return (
    <>
      <PageHero
        image="/images/greenhouse.jpg"
        eyebrow="About Yunju"
        title="기업 소개"
        description="충남지역에서 재배된 친환경 농산물을 가공·유통·판매하며, 소비자에게 정직하게 전달하는 로컬푸드 전문기업입니다."
      />

      <section className="section">
        <div className="container intro">
          <p className="eyebrow">{company.name}</p>
          <h2>소비자에게 정직하게 전달하는 로컬푸드 전문기업</h2>
          <p className="lead">
            윤주는 충남의 땅에서 자란 농산물을 가장 가까운 식탁으로 전합니다. 좋은 먹거리는 좋은 농부에게서
            나온다는 믿음으로, 농가와 소비자가 함께 웃을 수 있는 건강한 순환을 만들어 갑니다.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head" style={{ textAlign: 'center' }}>
            <p className="eyebrow">Core Values</p>
            <h2>윤주가 지키는 7가지 약속</h2>
          </div>
          <ValueWheel />
        </div>
      </section>

      <section className="section section--tint">
        <div className="container stories">
          {STORIES.map((s, i) => (
            <article key={s.title} className={`split ${i % 2 ? 'split--reverse' : ''}`}>
              <div className="split__media">
                <img src={s.image} alt={s.alt} loading="lazy" />
              </div>
              <div className="split__text">
                <p className="eyebrow">0{i + 1}</p>
                <h2>{s.title}</h2>
                <p className="lead">{s.text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">Business</p>
            <h2>사업 분야</h2>
          </div>
          <div className="biz-grid">
            {BUSINESS.map((b) => (
              <article key={b.title} className="biz-card">
                <img src={b.image} alt="" loading="lazy" />
                <div className="biz-card__body">
                  <h3>{b.title}</h3>
                  <p>{b.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">Company</p>
            <h2>회사 정보 · 오시는 길</h2>
          </div>
          <div className="info-card">
            <dl>
              <div><dt>회사명</dt><dd>{company.name}</dd></div>
              <div><dt>대표자</dt><dd>{company.ceo}</dd></div>
              <div><dt>주소</dt><dd>{company.address}</dd></div>
              <div><dt>대표전화</dt><dd><a href={`tel:${company.phone}`}>{company.phone}</a></dd></div>
              <div><dt>이메일</dt><dd><a href={`mailto:${company.email}`}>{company.email}</a></dd></div>
              <div><dt>사업자등록번호</dt><dd>{company.bizNumber}</dd></div>
            </dl>
            <a
              className="btn btn--primary"
              href={`https://map.naver.com/p/search/${encodeURIComponent('천안시 서북구 동서대로 163')}`}
              target="_blank"
              rel="noreferrer"
            >
              지도에서 보기
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
