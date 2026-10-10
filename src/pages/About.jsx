import { company } from '../data/company.js'
import PageHero from '../components/PageHero.jsx'

// 본문은 https://yunjufarm.co.kr/content/company, /content/safefood 내용을 반영했습니다.
const STORIES = [
  {
    icon: '🌱',
    title: '지속가능한 농업, 함께하는 성장',
    text: '윤주는 농산물을 판매하는 것보다 지역 농가와의 상생을 가장 중요한 가치로 생각합니다. 농가와 계약재배를 맺어 안정적이고 지속가능한 농업 생태계를 함께 만들어 가고 있습니다.',
  },
  {
    icon: '🥗',
    title: '자연을 담은 건강한 약속',
    text: '계약재배를 통해 생산부터 유통까지 전 과정을 관리하여, 누구나 안심하고 먹을 수 있는 먹거리 문화를 만들어 갑니다. 소비자의 일상에 작지만 확실한 변화를 주는 것이 윤주의 목표입니다.',
  },
  {
    icon: '🏡',
    title: '내가 사는 지역에서 자란 농산물',
    text: '매 계절 최고의 농산물을 공급하기 위해 농가와의 계약재배를 통해 안정적이고 지속가능한 농업 생태계를 함께 만들어가고 있습니다.',
  },
]

const BUSINESS = [
  { icon: '🍐', title: '로컬 과일세트', text: '천안 성환 배, 명품 사과, 사과·배 혼합 세트' },
  { icon: '🧃', title: '프리미엄 과일 농축액', text: '성환 배로 만든 100% 도라지 배즙 선물 세트' },
  { icon: '🤝', title: '지역상생 네트워크', text: '충남 농가와 손잡은 계약재배·로컬푸드 유통' },
]

export default function About() {
  return (
    <>
      <PageHero
        eyebrow="About Yunju"
        title="기업 소개"
        description="충남지역에서 재배된 친환경 농산물을 가공·유통·판매하며, 소비자에게 정직하게 전달하는 로컬푸드 전문기업입니다."
      />

      <section className="section">
        <div className="container about-intro">
          <div className="about-intro__badge" aria-hidden="true">
            <span>🌾</span>
          </div>
          <div>
            <p className="eyebrow">{company.name}</p>
            <h2>
              소비자에게 <em>정직하게</em> 전달하는
              <br />
              로컬푸드 전문기업
            </h2>
            <p className="lead">
              윤주는 충남의 땅에서 자란 농산물을 가장 가까운 식탁으로 전합니다. 좋은 먹거리는 좋은 농부에게서
              나온다는 믿음으로, 농가와 소비자가 함께 웃을 수 있는 건강한 순환을 만들어 갑니다.
            </p>
          </div>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">Our Promise</p>
            <h2>윤주가 지키는 약속</h2>
          </div>
          <div className="story-list">
            {STORIES.map((s, i) => (
              <article key={s.title} className="story">
                <span className="story__num">0{i + 1}</span>
                <span className="story__icon">{s.icon}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">Business</p>
            <h2>사업 분야</h2>
          </div>
          <div className="values">
            {BUSINESS.map((b) => (
              <article key={b.title} className="value-card">
                <span className="value-card__icon">{b.icon}</span>
                <h3>{b.title}</h3>
                <p>{b.text}</p>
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
