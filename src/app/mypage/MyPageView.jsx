'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'
import { useCart } from '@/components/cart.js'
import { CLAIM_STATUSES, readOrders, updateOrder } from '@/components/orders.js'
import { farmerOf } from '@/data/cart.js'
import { getProduct } from '@/data/products.js'
import { getProductDetail } from '@/data/productDetails.js'
import MarketCard from '@/components/MarketCard.jsx'
import OrderList from './OrderList.jsx'
import DeliveryList from './DeliveryList.jsx'

const TABS = [
  { id: 'orders', label: '주문 내역' },
  { id: 'delivery', label: '배송 조회' },
  { id: 'claims', label: '취소/반품' },
  { id: 'wish', label: '찜' },
]

const nowIso = () => new Date().toISOString()
const currentTime = () => new Date()

export default function MyPageView() {
  const { user, openModal } = useAuth()
  const { wish, ready } = useCart()
  const [tab, setTab] = useState('orders')
  const [orders, setOrders] = useState(null)
  // 배송 예정일 계산 기준 시각. 서버 화면과 어긋나지 않게 화면이 뜬 뒤 정합니다.
  const [now, setNow] = useState(null)

  // 주문은 브라우저 저장소에 있어서 화면이 뜬 뒤에 읽습니다. 주소 끝(#wish 등)으로 탭을 바로 열 수 있습니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setOrders(readOrders())
    setNow(currentTime())
    const hash = window.location.hash.slice(1)
    if (TABS.some((t) => t.id === hash)) setTab(hash)
  }, [])

  const pick = (id) => {
    setTab(id)
    window.history.replaceState(null, '', `#${id}`)
  }

  // 취소는 바로 '취소 완료', 반품은 확인이 필요해 '반품 신청'으로 남깁니다.
  const claim = (order, kind, reason) => {
    setOrders(
      updateOrder(order.id, {
        status: kind === 'cancel' ? '취소 완료' : '반품 신청',
        claim: { kind, reason, at: nowIso() },
      }),
    )
    pick('claims')
  }

  const active = orders?.filter((o) => !CLAIM_STATUSES.includes(o.status)) ?? []
  const claimed = orders?.filter((o) => CLAIM_STATUSES.includes(o.status)) ?? []
  const wished = wish.map(getProduct).filter(Boolean)
  const counts = { orders: active.length, delivery: active.length, claims: claimed.length, wish: wished.length }

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop mk-my">
        <h1 className="mk-shop__title">마이페이지</h1>

        <section className="mk-panel mk-my__profile">
          {user ? (
            <>
              <div>
                <strong>{user.name}님, 반가워요!</strong>
                <p>{user.email}</p>
              </div>
              <span style={{ display: 'flex', gap: 8 }}>
                {/* 승인된 판매자는 생산자 센터로, 아니면 입점 신청 화면으로 갑니다. (src/app/seller/layout.jsx) */}
                <Link href="/seller" className="mk-btn mk-btn--outline">
                  생산자 센터 · 입점 신청
                </Link>
                <button type="button" className="mk-btn mk-btn--outline" onClick={() => openModal()}>
                  계정 관리
                </button>
              </span>
            </>
          ) : (
            <>
              <div>
                <strong>로그인하면 더 편하게 쓸 수 있어요</strong>
                <p>주문·찜 내역을 한곳에서 볼 수 있어요.</p>
              </div>
              <button type="button" className="mk-btn mk-btn--green" onClick={() => openModal('login')}>
                로그인
              </button>
            </>
          )}
        </section>

        <div className="mk-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`my-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="my-panel"
              className="mk-tab"
              onClick={() => pick(t.id)}
            >
              {t.label}
              {orders && <span className="mk-tab__count">{counts[t.id]}</span>}
            </button>
          ))}
        </div>

        <div id="my-panel" role="tabpanel" aria-labelledby={`my-tab-${tab}`} className="mk-tabpanel">
          <p className="mk-mock">회원 서버가 연결되기 전이라, 이 브라우저에서 한 주문·찜만 보여요.</p>

          {orders === null || !ready || !now ? (
            <p className="mk-empty">불러오고 있어요…</p>
          ) : tab === 'orders' ? (
            <OrderList
              orders={active}
              onClaim={claim}
              empty={
                <div className="mk-empty">
                  <p>진행 중인 주문이 없어요.</p>
                  <Link href="/#season" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
                    이달의 제철상품 보기
                  </Link>
                </div>
              }
            />
          ) : tab === 'delivery' ? (
            <DeliveryList orders={active} now={now} empty={<p className="mk-empty">배송 중인 주문이 없어요.</p>} />
          ) : tab === 'claims' ? (
            <>
              <p className="mk-shop__hint">
                보내기 전(입금 대기·결제 완료)에는 주문 내역에서 바로 취소할 수 있고, 받은 뒤에는 반품을 신청할 수 있어요.
              </p>
              <OrderList orders={claimed} empty={<p className="mk-empty">취소·반품한 주문이 없어요.</p>} />
            </>
          ) : wished.length > 0 ? (
            <div className="mk-grid">
              {wished.map((p) => (
                <MarketCard
                  key={p.id}
                  product={p}
                  farmer={farmerOf(p.id)}
                  badge={p.origin}
                  soldOut={getProductDetail(p.id).stock === 0}
                />
              ))}
            </div>
          ) : (
            <div className="mk-empty">
              <p>찜한 상품이 없어요. 상품 사진의 ♡를 눌러 담아 보세요.</p>
              <Link href="/products" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
                상품 보러 가기
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
