import Link from 'next/link'
import { farmers } from '@/data/farmers.js'
import { getProduct } from '@/data/products.js'
import PageHero from '@/components/PageHero.jsx'

export const metadata = {
  title: '함께하는 사람들',
  description: '윤주 로컬마켓에 직접 상품을 올리는 천안 지역 생산자를 소개합니다.',
}

export default function PeoplePage() {
  return (
    <>
      <PageHero
        image="/images/harvest.jpg"
        eyebrow="People"
        title="함께하는 사람들"
        description="윤주 로컬마켓에 직접 상품을 올리는 천안 지역 생산자들입니다. 정직한 땀방울이 식탁 위의 건강이 됩니다."
      />
      <section className="section">
        <div className="container">
          <div className="farmer-grid">
            {farmers.map((f) => (
              <article key={f.id} className="farmer-card">
                <div className="farmer-card__media">
                  <img src={f.image} alt={`${f.name}의 농장`} loading="lazy" />
                </div>
                <div className="farmer-card__body">
                  <p className="farmer-card__region">
                    {f.region} · 농사 {f.years}년차
                  </p>
                  <h3>
                    <Link href={`/people/${f.id}`}>{f.name} 상점 →</Link>
                  </h3>
                  <p className="farmer-card__quote">“{f.quote}”</p>
                  <div className="farmer-card__crops">
                    {f.crops.map((id) => (
                      <Link key={id} href={`/products/${id}`} className="crop-chip">
                        {getProduct(id).name}
                      </Link>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="join">
            <div>
              <h3>윤주 로컬마켓에 입점할 생산자를 찾습니다</h3>
              <p>사진 한 장, 가격 하나면 판매를 시작할 수 있어요. 천안 지역 생산자의 입점을 기다립니다.</p>
            </div>
            <Link href="/seller" className="btn btn--primary">
              생산자로 입점하기
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
