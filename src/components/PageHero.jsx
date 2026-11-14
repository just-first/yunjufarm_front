// 페이지 맨 위 제목. 홈 섹션 제목과 같은 모양(가운데 큰 제목 + 회색 한 줄 설명)으로, 사진 없이 둡니다.
export default function PageHero({ title, description }) {
  return (
    <section className="page-hero">
      <div className="page-hero__inner">
        <h1>{title}</h1>
        {description && <p className="page-hero__desc">{description}</p>}
      </div>
    </section>
  )
}
