import Link from 'next/link'
import Placeholder, { Tbd } from '@/components/Placeholder.jsx'

// 농가 이야기 본문은 아직 받은 자료가 없어 농가 데이터로 만든 임시 문장입니다.
// 인터뷰 후 farmers.js에 story 필드를 추가해 교체해주세요.
const storyOf = (farmer, product) =>
  farmer.story ?? [
    `${farmer.region}에서 ${farmer.years}년째 농사를 짓고 있습니다. ${product.name}은(는) 이 땅의 기후와 흙에 가장 잘 맞는 작물이라 해마다 같은 밭에서 정성껏 키워 왔습니다.`,
    '윤주와 계약재배를 시작한 뒤로는 수확량보다 맛을 먼저 봅니다. 다 익었을 때만 거두고, 선별장에서 한 번 더 골라 보내드립니다.',
  ]

const yearOf = (product) => [
  { step: '밭 만들기', text: '퇴비를 넣고 흙을 쉬게 합니다.' },
  { step: '심고 가꾸기', text: '날씨에 맞춰 물과 햇빛을 조절합니다.' },
  { step: '수확', text: `제철 ${product.season}에 거둡니다.` },
  { step: '선별·포장', text: '크기와 상태를 보고 다시 고릅니다.' },
]

export default function FarmerStory({ farmer, product }) {
  if (!farmer) {
    return (
      <div className="farm-story farm-story--empty">
        <Placeholder label="생산자 사진" size="800×600" />
        <div>
          <p className="eyebrow">이 상품을 키운 사람</p>
          <h3><Tbd>생산자 이름</Tbd></h3>
          <p className="farm-story__text">
            <Tbd>생산자 소개 문구</Tbd>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="farm-story">
      <div className="farm-story__head">
        <img className="farm-story__photo" src={farmer.image} alt={`${farmer.name}의 밭`} loading="lazy" />
        <div className="farm-story__intro">
          <p className="eyebrow">이 상품을 키운 사람</p>
          <h3>{farmer.name}</h3>
          <p className="farm-story__meta">
            {farmer.region} · 농사 {farmer.years}년째
          </p>
          <blockquote className="farm-story__quote">“{farmer.quote}”</blockquote>
          {storyOf(farmer, product).map((p) => (
            <p key={p} className="farm-story__text">{p}</p>
          ))}
          <dl className="farm-story__facts">
            <div><dt>인증</dt><dd>{farmer.certification ?? <Tbd>인증 정보</Tbd>}</dd></div>
            <div><dt>재배 면적</dt><dd>{farmer.area ?? <Tbd>면적</Tbd>}</dd></div>
          </dl>
        </div>
      </div>

      <ol className="farm-year">
        {yearOf(product).map((s, i) => (
          <li key={s.step}>
            <span className="farm-year__num">{i + 1}</span>
            <strong>{s.step}</strong>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>

      <div className="farm-story__gallery">
        <Placeholder label="밭 전경" size="600×450" />
        <Placeholder label="수확하는 모습" size="600×450" />
        <Placeholder label="선별·포장 작업" size="600×450" />
      </div>

      <Link href="/people" className="link-more">함께하는 농가 더 보기 →</Link>
    </div>
  )
}
