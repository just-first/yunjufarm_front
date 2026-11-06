'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { readOrders } from '@/components/orders.js'
import { Tbd } from '@/components/Placeholder.jsx'
import SurveyCard from '@/components/SurveyCard.jsx'
import { formatPrice } from '@/data/products.js'

export default function OrderComplete({ id }) {
  // undefined: 불러오는 중, null: 없는 주문
  const [order, setOrder] = useState(undefined)

  // 주문은 브라우저 저장소에 있어서 화면이 뜬 뒤에 읽습니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setOrder(readOrders().find((o) => o.id === id) ?? null)
  }, [id])

  if (order === undefined) return <div className="mk"><p className="mk-empty">주문 정보를 불러오고 있어요…</p></div>

  if (order === null) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty">
          <p>주문 정보를 찾을 수 없어요. 다른 기기나 브라우저에서 한 주문은 여기서 보이지 않아요.</p>
          <Link href="/mypage#orders" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            마이페이지 주문 내역 보기
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop mk-complete">
        <div className="mk-done" role="status">
          <span className="mk-done__check" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 5 5L20 7" />
            </svg>
          </span>
          <div className="mk-done__text">
            <strong>주문이 접수됐어요</strong>
            <p>
              주문번호 <b>{order.id}</b> · {order.status}
            </p>
          </div>
        </div>

        {order.payment === '무통장입금' && (
          <section className="mk-panel">
            <h2 className="mk-panel__title">입금 안내</h2>
            <dl className="mk-dl">
              <div>
                <dt>입금 금액</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
              <div>
                <dt>입금 계좌</dt>
                <dd>
                  <Tbd>입금 계좌</Tbd>
                </dd>
              </div>
              <div>
                <dt>입금자명</dt>
                <dd>{order.receiver.name}</dd>
              </div>
            </dl>
            <p className="mk-form__hint">입금이 확인되면 생산자가 상품을 준비해 보내드려요.</p>
          </section>
        )}

        <section className="mk-panel">
          <h2 className="mk-panel__title">주문 상품</h2>
          <ul className="mk-lines mk-lines--compact">
            {order.items.map((it) => (
              <li key={`${it.productId}|${it.option}`}>
                <div className="mk-lines__info">
                  <strong>{it.name}</strong>
                  <span>
                    {it.farmer ?? '생산자'} · {it.option} · {it.qty}개
                  </span>
                </div>
                <strong className="mk-lines__total">{formatPrice(it.total)}</strong>
              </li>
            ))}
          </ul>
          <dl className="mk-dl">
            <div>
              <dt>상품 금액</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            <div>
              <dt>배송비</dt>
              <dd>{order.shipping === 0 ? '무료' : formatPrice(order.shipping)}</dd>
            </div>
            <div className="mk-summary__total">
              <dt>총 결제 금액</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </section>

        <section className="mk-panel">
          <h2 className="mk-panel__title">받는 분</h2>
          <dl className="mk-dl">
            <div>
              <dt>이름</dt>
              <dd>{order.receiver.name}</dd>
            </div>
            <div>
              <dt>연락처</dt>
              <dd>{order.receiver.phone}</dd>
            </div>
            <div>
              <dt>주소</dt>
              <dd>{order.receiver.address}</dd>
            </div>
            {order.receiver.memo && (
              <div>
                <dt>요청사항</dt>
                <dd>{order.receiver.memo}</dd>
              </div>
            )}
          </dl>
        </section>

        <SurveyCard />

        <div className="mk-complete__actions">
          <Link href="/mypage#orders" className="mk-btn mk-btn--outline">
            주문 내역 보기
          </Link>
          <Link href="/" className="mk-btn mk-btn--green">
            쇼핑 계속하기
          </Link>
        </div>
      </div>
    </div>
  )
}
