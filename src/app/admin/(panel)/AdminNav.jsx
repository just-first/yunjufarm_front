'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ADMIN_MENU } from '../menu.js'

const MENU = [{ href: '/admin', label: '대시보드' }, ...ADMIN_MENU.map((m) => ({ ...m, href: `/admin/${m.slug}` }))]

// '문의 관리' 옆 숫자를 다시 세는 간격. 화면을 띄워 둔 동안 새로 들어온 문의도 보이게 합니다.
const REFRESH_MS = 60_000
// 문의 관리 화면에서 답변을 등록하면 이 이름으로 알려 숫자를 바로 다시 셉니다. (InquiriesManager.jsx)
export const INQUIRIES_CHANGED = 'admin:inquiries-changed'

// 답변 대기 중인 1:1 문의 수. 메뉴를 옮길 때·1분마다·답변을 등록했을 때 다시 셉니다. 못 읽으면 숫자를 숨깁니다.
function useWaitingInquiries(pathname) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let alive = true
    const load = () =>
      fetch('/api/admin/inquiries/count', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => alive && setCount(data?.waiting ?? 0))
        .catch(() => alive && setCount(0))
    load()
    const timer = setInterval(load, REFRESH_MS)
    window.addEventListener(INQUIRIES_CHANGED, load)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener(INQUIRIES_CHANGED, load)
    }
  }, [pathname])
  return count
}

export default function AdminNav() {
  const pathname = usePathname()
  const waiting = useWaitingInquiries(pathname)
  const isActive = (href) => (href === '/admin' ? pathname === href : pathname.startsWith(href))
  const badgeOf = (item) => (item.slug === 'inquiries' && waiting > 0 ? waiting : 0)

  return (
    <nav className="admin-nav" aria-label="관리자 메뉴">
      {MENU.map((item) => {
        const badge = badgeOf(item)
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`admin-nav__link ${isActive(item.href) ? 'is-active' : ''}`}
            aria-current={isActive(item.href) ? 'page' : undefined}
          >
            {item.label}
            {item.phase === 2 && <span className="admin-nav__phase">2차</span>}
            {badge > 0 && (
              <span className="admin-nav__badge" aria-label={`답변 대기 ${badge}건`}>
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
