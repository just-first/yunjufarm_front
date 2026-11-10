import { credits } from '@/data/credits.js'

export const metadata = {
  title: '사진 출처',
  description: '이 사이트에 사용한 사진의 저작자와 라이선스 정보입니다.',
}

export default function CreditsPage() {
  return (
    <section className="section">
      <div className="container credits">
        <h1>사진 출처</h1>
        <p className="lead">이 사이트의 사진은 아래 저작자의 작품이며, 각 라이선스에 따라 사용했습니다.</p>
        <ul className="credits__list">
          {credits.map((c) => (
            <li key={c.file}>
              <img src={`/images/${c.file}`} alt="" loading="lazy" />
              <div>
                <a href={c.source} target="_blank" rel="noreferrer">
                  {c.title}
                </a>
                <p>
                  {c.creator} ·{' '}
                  <a href={c.licenseUrl} target="_blank" rel="noreferrer">
                    {c.license}
                  </a>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
