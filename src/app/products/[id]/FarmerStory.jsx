import Link from 'next/link'

// 농가 이야기. 농가가 실제로 적은 값(사진·한마디·이야기·경력)만 보여 줍니다.
// 비어 있는 칸은 그리지 않습니다. 보여 줄 게 이름·지역뿐이면 상세 페이지가 섹션 자체를 뺍니다.

export default function FarmerStory({ farmer, hidePhoto = false }) {
  const meta = [farmer.region, farmer.years && `농사 ${farmer.years}년째`].filter(Boolean).join(' · ')
  return (
    <div className="farm-story">
      <div className="farm-story__head">
        {farmer.image && !hidePhoto && <img className="farm-story__photo" src={farmer.image} alt={`${farmer.name}의 밭`} loading="lazy" />}
        <div className="farm-story__intro">
          <p className="eyebrow">이 상품을 키운 사람</p>
          <h3>{farmer.name}</h3>
          {meta && <p className="farm-story__meta">{meta}</p>}
          {farmer.quote && <blockquote className="farm-story__quote">“{farmer.quote}”</blockquote>}
          {farmer.story?.map((p) => (
            <p key={p} className="farm-story__text">
              {p}
            </p>
          ))}
        </div>
      </div>

      <Link href="/people" className="link-more">함께하는 농가 더 보기</Link>
    </div>
  )
}
