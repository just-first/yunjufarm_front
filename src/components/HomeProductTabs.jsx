'use client'

import { useState } from 'react'
import Link from 'next/link'
import MarketCard from './MarketCard.jsx'

// 메인 '판매 중인 상품' 칸. 제목 오른쪽에 분류 탭을 두고, 고른 탭의 상품을 보여 줍니다.
// 탭별 상품은 page.jsx가 서버에서 골라 넘기며, 상품이 없는 탭은 미리 빠져 있습니다.
// 모양은 src/app/home.css(.hm-*)에서 정합니다.
export default function HomeProductTabs({ title, desc, tabs }) {
  const [active, setActive] = useState(tabs[0]?.id)
  const current = tabs.find((t) => t.id === active) ?? tabs[0]

  return (
    <>
      <div className="hm-head hm-head--row">
        <div>
          <h2 id="hm-season-h">
            <Link href="/products">{title}</Link>
          </h2>
          {desc && <p className="hm-head__line">{desc}</p>}
        </div>
        {tabs.length > 1 && (
          <div className="hm-tabs" role="tablist" aria-label="상품 분류">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`home-tab-${t.id}`}
                aria-selected={t.id === current.id}
                aria-controls="home-tabpanel"
                className="hm-tab"
                onClick={() => setActive(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {current ? (
        <div id="home-tabpanel" role="tabpanel" aria-labelledby={`home-tab-${current.id}`} className="hm-grid">
          {current.products.map((p) => (
            <MarketCard key={p.id} product={p} farmer={p.farmer} soldOut={p.soldOut} />
          ))}
        </div>
      ) : (
        <p className="hm-empty">아직 판매 중인 상품이 없어요. 생산자가 상품을 올리면 여기에 보여요.</p>
      )}
      <p className="hm-more">
        <Link href="/products" className="hm-link">
          상품 전체 보기 →
        </Link>
      </p>
    </>
  )
}
