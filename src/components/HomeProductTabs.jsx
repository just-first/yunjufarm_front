'use client'

import { useState } from 'react'
import Link from 'next/link'
import MarketCard from './MarketCard.jsx'

// 메인 '판매 중인 상품' 칸. 제목 오른쪽에 분류 탭을 두고, 고른 탭의 상품을 보여 줍니다.
// 탭별 상품은 page.jsx가 서버에서 골라 넘기며, 상품이 없는 탭은 미리 빠져 있습니다.
export default function HomeProductTabs({ title, desc, tabs }) {
  const [active, setActive] = useState(tabs[0]?.id)
  const current = tabs.find((t) => t.id === active) ?? tabs[0]

  return (
    <>
      <div className="mk-head mk-head--tabs">
        <div>
          <h2>{title}</h2>
          {desc && <p className="mk-head__desc">{desc}</p>}
        </div>
        {tabs.length > 1 && (
          <div className="mk-tabs" role="tablist" aria-label="상품 분류">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`home-tab-${t.id}`}
                aria-selected={t.id === current.id}
                aria-controls="home-tabpanel"
                className={`mk-tab ${t.id === current.id ? 'is-active' : ''}`}
                onClick={() => setActive(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {current ? (
        <div id="home-tabpanel" role="tabpanel" aria-labelledby={`home-tab-${current.id}`} className="mk-grid mk-grid--home">
          {current.products.map((p) => (
            <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
          ))}
        </div>
      ) : (
        <p className="mk-empty">아직 판매 중인 상품이 없어요. 생산자가 상품을 올리면 여기에 보여요.</p>
      )}
      <p className="mk-more-row">
        <Link href="/products" className="mk-more">
          상품 전체 보기 →
        </Link>
      </p>
    </>
  )
}
