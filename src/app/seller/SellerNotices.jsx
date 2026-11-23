'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

// 판매자 센터 위쪽 알림 (/api/seller/notifications): 새 주문 · 오늘 보낼 주문 · 보낼 날짜가 지난 주문 · 새 문의.
// 안 읽은 알림이 없으면 아무것도 그리지 않습니다. 눌러서 이동하거나 [확인]을 누르면 읽음으로 바뀝니다.
// 알림을 남기는 곳: src/lib/seller/alerts.js

const SHOWN = 5
const BUTTON = { order_paid: '주문 보기', ship_due: '주문 보기', ship_late: '주문 보기', inquiry_received: '답하러 가기' }

const markRead = (ids) =>
  fetch('/api/seller/notifications', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ids ? { ids } : {}),
  }).catch(() => {})

export default function SellerNotices() {
  const [items, setItems] = useState([])

  useEffect(() => {
    let alive = true
    fetch('/api/seller/notifications')
      .then((res) => (res.ok ? res.json() : { notifications: [] }))
      .then((data) => alive && setItems(data.notifications ?? []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (!items.length) return null

  const dismiss = (id) => {
    setItems((list) => list.filter((n) => n.id !== id))
    markRead([id])
  }
  const dismissAll = () => {
    setItems([])
    markRead()
  }

  return (
    <div className="mk-wrap">
      <section className="mk-panel mk-notice mk-seller-notice" aria-label="새 알림">
        {items.slice(0, SHOWN).map((n) => (
          <div key={n.id} className={`mk-notice__item${n.kind === 'ship_late' ? ' is-late' : ''}`}>
            <div>
              <strong>{n.title}</strong>
              {n.body && <p>{n.body}</p>}
            </div>
            <span className="mk-notice__actions">
              {n.link && (
                <Link href={n.link} className="mk-btn mk-btn--green" onClick={() => dismiss(n.id)}>
                  {BUTTON[n.kind] ?? '보기'}
                </Link>
              )}
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => dismiss(n.id)}>
                확인
              </button>
            </span>
          </div>
        ))}
        {items.length > 1 && (
          <div className="mk-notice__item">
            <p>{items.length > SHOWN ? `알림이 ${items.length - SHOWN}개 더 있어요.` : ''}</p>
            <button type="button" className="mk-btn mk-btn--outline" onClick={dismissAll}>
              모두 확인
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
