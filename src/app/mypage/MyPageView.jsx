'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'
import { useCart } from '@/components/cart.js'
import { CLAIM_STATUSES, orderApi } from '@/components/orders.js'
import OrderList from './OrderList.jsx'
import DeliveryList from './DeliveryList.jsx'
import WishTab from './WishTab.jsx'
import ReviewTab from './ReviewTab.jsx'
import InquiryTab from './InquiryTab.jsx'
import SurveyCard from '@/components/SurveyCard.jsx'
import NoticeList from './NoticeList.jsx'

const TABS = [
  { id: 'orders', label: '주문 내역' },
  { id: 'delivery', label: '배송 조회' },
  { id: 'claims', label: '취소/반품' },
  { id: 'wish', label: '찜' },
  { id: 'reviews', label: '구매 후기' },
  { id: 'inquiries', label: '문의' },
]

// 주문·찜·구매 후기·문의 모두 서버(DB)에 있습니다. 주문 API: src/app/api/orders
const currentTime = () => new Date()

export default function MyPageView({ shipping, initialTab }) {
  const { user } = useAuth()
  const { wish, ready } = useCart()
  const [tab, setTab] = useState(TABS.some((t) => t.id === initialTab) ? initialTab : 'orders')
  const [points, setPoints] = useState(null)
  useEffect(() => {
    fetch('/api/points')
      .then((r) => (r.ok ? r.json() : null))
      .then(setPoints)
      .catch(() => {})
  }, [])
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  // 배송 예정일 계산 기준 시각. 서버 화면과 어긋나지 않게 화면이 뜬 뒤 정합니다.
  const [now, setNow] = useState(null)

  // 주문은 화면이 뜬 뒤 서버에서 읽습니다. 주소 끝(#wish 등)으로 탭을 바로 열 수 있습니다.
  useEffect(() => {
    let alive = true
    orderApi('/api/orders')
      .then((d) => alive && setOrders(d.orders))
      .catch((e) => {
        if (!alive) return
        setLoadError(e.message)
        setOrders([])
      })
    // oxlint-disable-next-line react/set-state-in-effect
    setNow(currentTime())
    const hash = window.location.hash.slice(1)
    if (TABS.some((t) => t.id === hash)) setTab(hash)
    return () => {
      alive = false
    }
  }, [])

  const pick = (id) => {
    setTab(id)
    window.history.replaceState(null, '', `#${id}`)
  }

  // 취소는 토스 결제까지 바로 취소('취소 완료'), 반품은 관리자 확인이 필요해 '반품 신청'으로 남깁니다.
  // 실패하면 메시지를 던져 OrderList가 보여 줍니다.
  const claim = async (order, kind, reason, images, want) => {
    const { order: next } = await orderApi(`/api/orders/${encodeURIComponent(order.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: kind, reason, ...(images?.length && { images }), ...(want && { want }) }),
    })
    setOrders((list) => list.map((o) => (o.id === next.id ? next : o)))
    pick('claims')
  }

  // 구매 확정: 배송 완료 → 구매 확정. 확정 뒤에는 반품을 신청할 수 없습니다.
  const confirmOrder = async (order) => {
    const { order: next } = await orderApi(`/api/orders/${encodeURIComponent(order.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'confirm' }),
    })
    setOrders((list) => list.map((o) => (o.id === next.id ? next : o)))
  }

  // 배송 상황을 열어 배송 완료로 바뀐 주문은 다시 읽어 상태 표시를 맞춥니다. (실패해도 화면은 그대로)
  const refreshOrder = (order) =>
    orderApi(`/api/orders/${encodeURIComponent(order.id)}`)
      .then(({ order: next }) => setOrders((list) => list.map((o) => (o.id === next.id ? next : o))))
      .catch(() => {})

  const active = orders?.filter((o) => !CLAIM_STATUSES.includes(o.status)) ?? []
  const claimed = orders?.filter((o) => CLAIM_STATUSES.includes(o.status)) ?? []
  const counts = { orders: active.length, delivery: active.length, claims: claimed.length, wish: ready ? wish.length : undefined }

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop mk-my">
        <h1 className="mk-shop__title">마이페이지</h1>

        {/* 로그인 확인은 page.jsx(서버)가 합니다. 로그인 정보가 브라우저에 반영되기 전 잠깐은 이름이 비어 있습니다. */}
        <section className="mk-panel mk-my__profile">
          <div>
            <strong>{user ? `${user.name || '회원'}님, 반가워요!` : ' '}</strong>
            <p>{user?.email}</p>
          </div>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {points && (
              <span
                className="mk-my__points"
                title={points.rates?.on === false ? undefined : `사진 후기 ${points.rates.photo}원 · 글 후기 ${points.rates.text}원 적립`}
              >
                적립금 <strong>{points.balance.toLocaleString('ko-KR')}원</strong>
              </span>
            )}
            <Link href="/mypage/account" className="mk-btn mk-btn--outline">
              계정 관리
            </Link>
          </span>
        </section>

        <NoticeList onOpen={pick} />

        <SurveyCard />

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
              {orders && counts[t.id] !== undefined && <span className="mk-tab__count">{counts[t.id]}</span>}
            </button>
          ))}
        </div>

        <div id="my-panel" role="tabpanel" aria-labelledby={`my-tab-${tab}`} className="mk-tabpanel">
          {loadError && ['orders', 'delivery', 'claims'].includes(tab) && <p className="mk-field__error" role="alert">{loadError}</p>}

          {tab === 'wish' ? (
            <WishTab />
          ) : tab === 'reviews' ? (
            <ReviewTab rates={points?.rates} />
          ) : tab === 'inquiries' ? (
            <InquiryTab />
          ) : orders === null || !now ? (
            <p className="mk-empty">불러오고 있어요…</p>
          ) : tab === 'orders' ? (
            <OrderList
              orders={active}
              onClaim={claim}
              withPhotos
              onConfirm={confirmOrder}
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
            <DeliveryList orders={active} now={now} rules={shipping} onRefresh={refreshOrder} empty={<p className="mk-empty">배송 중인 주문이 없어요.</p>} />
          ) : (
            <>
              <p className="mk-shop__hint">
                보내기 전(입금 대기·결제 완료)에는 주문 내역에서 바로 취소할 수 있고, 받은 뒤에는 반품을 신청할 수 있어요.
              </p>
              <OrderList orders={claimed} empty={<p className="mk-empty">취소·반품한 주문이 없어요.</p>} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
