'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

// 마이페이지 위쪽 알림 (/api/notifications). 지금은 '구매 후기 요청'(예약 작업이 남김)만 있습니다.
// 안 읽은 알림이 없으면 아무것도 그리지 않습니다. 눌러서 이동하거나 [닫기]를 누르면 읽음으로 바뀝니다.

const markRead = (ids) =>
  fetch('/api/notifications', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  }).catch(() => {})

export default function NoticeList({ onOpen }) {
  const [items, setItems] = useState([])

  useEffect(() => {
    let alive = true
    fetch('/api/notifications')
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

  // 같은 마이페이지 안의 탭으로 가는 알림은 탭만 바꿉니다.
  const open = (n, e) => {
    const tab = n.link?.startsWith('/mypage') ? new URLSearchParams(n.link.split('?')[1] ?? '').get('tab') : null
    if (tab && onOpen) {
      e.preventDefault()
      onOpen(tab)
    }
    dismiss(n.id)
  }

  return (
    <section className="mk-panel mk-notice" aria-label="알림">
      {items.map((n) => (
        <div key={n.id} className="mk-notice__item">
          <div>
            <strong>{n.title}</strong>
            {n.body && <p>{n.body}</p>}
          </div>
          <span className="mk-notice__actions">
            {n.link && (
              <Link href={n.link} className="mk-btn mk-btn--green" onClick={(e) => open(n, e)}>
                {n.kind === 'review_request' ? '후기 쓰기' : '보기'}
              </Link>
            )}
            <button type="button" className="mk-btn mk-btn--outline" onClick={() => dismiss(n.id)}>
              닫기
            </button>
          </span>
        </div>
      ))}
    </section>
  )
}
