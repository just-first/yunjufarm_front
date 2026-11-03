'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useCart } from '@/components/cart.js'
import MarketCard from '@/components/MarketCard.jsx'

// 마이페이지 → 찜. 서버에 저장된 찜 목록을 상품 카드로 보여 줍니다. (/api/wishlist?products=1)
// 카드의 ♡를 눌러 풀면 목록에서도 빠집니다.
export default function WishTab() {
  const { wish, ready } = useCart()
  const [cards, setCards] = useState(null)
  const [failed, setFailed] = useState(false)
  const key = wish.join(',')

  useEffect(() => {
    if (!ready) return
    let active = true
    fetch('/api/wishlist?products=1')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => active && setCards(data.products))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [ready, key])

  if (failed) return <p className="mk-empty">찜 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
  if (cards === null) return <p className="mk-empty">불러오고 있어요…</p>

  // 방금 찜을 푼 상품은 다시 읽기 전에도 바로 뺍니다.
  const shown = cards.filter((p) => wish.includes(p.id))
  if (shown.length === 0) {
    return (
      <div className="mk-empty">
        <p>찜한 상품이 없어요. 상품 사진의 ♡를 눌러 담아 보세요.</p>
        <Link href="/products" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
          상품 보러 가기
        </Link>
      </div>
    )
  }
  return (
    <div className="mk-grid">
      {shown.map((p) => (
        <MarketCard key={p.id} product={p} farmer={p.farmer} badge={p.origin} soldOut={p.soldOut} />
      ))}
    </div>
  )
}
