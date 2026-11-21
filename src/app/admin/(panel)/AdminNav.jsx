'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ADMIN_GROUPS, findMenu } from '../menu.js'

// 맨 위 '대시보드' 다음에 묶음(ADMIN_GROUPS)이 옵니다. 메뉴가 하나뿐인 묶음은 바로 링크입니다.
const DASHBOARD = { href: '/admin', label: '대시보드' }
const GROUPS = ADMIN_GROUPS.map((g) => ({
  label: g.label,
  items: g.slugs.map(findMenu).filter(Boolean).map((m) => ({ ...m, href: `/admin/${m.slug}` })),
}))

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

  // 펼친 묶음. 지금 보고 있는 화면이 든 묶음은 늘 펼칩니다.
  const [open, setOpen] = useState(() => new Set())
  const toggle = (label) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(label)) next.delete(label)
      else next.add(label)
      return next
    })

  const link = (item, sub) => {
    const badge = badgeOf(item)
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`admin-nav__link ${sub ? 'admin-nav__link--sub' : ''} ${isActive(item.href) ? 'is-active' : ''}`}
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
  }

  return (
    <nav className="admin-nav" aria-label="관리자 메뉴">
      {link(DASHBOARD)}
      {GROUPS.map((group) => {
        if (group.items.length === 1) return link(group.items[0])
        const current = group.items.some((item) => isActive(item.href))
        const expanded = current || open.has(group.label)
        // 접혀 있을 때도 답변 대기 문의 수는 묶음 제목 옆에 보여 줍니다.
        const badge = expanded ? 0 : group.items.reduce((sum, item) => sum + badgeOf(item), 0)
        const id = `admin-nav-${group.items[0].slug}`
        return (
          <div key={group.label} className={`admin-nav__group ${current ? 'is-current' : ''}`}>
            <button
              type="button"
              className="admin-nav__head"
              aria-expanded={expanded}
              aria-controls={id}
              onClick={() => !current && toggle(group.label)}
            >
              {group.label}
              {badge > 0 && (
                <span className="admin-nav__badge" aria-label={`답변 대기 ${badge}건`}>
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
              <span className="admin-nav__caret" aria-hidden="true" />
            </button>
            {expanded && (
              <div id={id} className="admin-nav__items">
                {group.items.map((item) => link(item, true))}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}
