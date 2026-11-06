'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'
import { useCart } from '@/components/cart.js'
import { CLAIM_STATUSES, readOrders, updateOrder } from '@/components/orders.js'
import OrderList from './OrderList.jsx'
import DeliveryList from './DeliveryList.jsx'
import WishTab from './WishTab.jsx'
import ReviewTab from './ReviewTab.jsx'
import InquiryTab from './InquiryTab.jsx'
import SurveyCard from '@/components/SurveyCard.jsx'

const TABS = [
  { id: 'orders', label: '주문 내역' },
  { id: 'delivery', label: '배송 조회' },
  { id: 'claims', label: '취소/반품' },
  { id: 'wish', label: '찜' },
  { id: 'reviews', label: '후기' },
  { id: 'inquiries', label: '문의' },
]

// 주문은 아직 이 브라우저에 저장합니다(주문·결제를 서버로 옮길 때 바뀝니다). 찜·후기·문의는 서버에 있습니다.
const LOCAL_TABS = ['orders', 'delivery', 'claims']

const nowIso = () => new Date().toISOString()
const currentTime = () => new Date()

export default function MyPageView({ shipping }) {
  const { user } = useAuth()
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
          <span style={{ display: 'flex', gap: 8 }}>
            {/* 승인된 판매자는 생산자 센터로, 아니면 입점 신청 화면으로 갑니다. (src/app/seller/layout.jsx) */}
            <Link href="/seller" className="mk-btn mk-btn--outline">
              생산자 센터 · 입점 신청
            </Link>
            <Link href="/mypage/account" className="mk-btn mk-btn--outline">
              계정 관리
            </Link>
          </span>
        </section>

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
          {LOCAL_TABS.includes(tab) && <p className="mk-mock">주문 기능을 서버로 옮기기 전이라, 이 브라우저에서 한 주문만 보여요.</p>}

          {tab === 'wish' ? (
            <WishTab />
          ) : tab === 'reviews' ? (
            <ReviewTab />
          ) : tab === 'inquiries' ? (
            <InquiryTab />
          ) : orders === null || !now ? (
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
            <DeliveryList orders={active} now={now} rules={shipping} empty={<p className="mk-empty">배송 중인 주문이 없어요.</p>} />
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
