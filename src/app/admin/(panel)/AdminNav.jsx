'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ADMIN_MENU } from '../menu.js'

const MENU = [{ href: '/admin', label: '대시보드' }, ...ADMIN_MENU.map((m) => ({ ...m, href: `/admin/${m.slug}` }))]

export default function AdminNav() {
  const pathname = usePathname()
  const isActive = (href) => (href === '/admin' ? pathname === href : pathname.startsWith(href))

  return (
    <nav className="admin-nav" aria-label="관리자 메뉴">
      {MENU.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`admin-nav__link ${isActive(item.href) ? 'is-active' : ''}`}
          aria-current={isActive(item.href) ? 'page' : undefined}
        >
          {item.label}
          {item.phase === 2 && <span className="admin-nav__phase">2차</span>}
        </Link>
      ))}
    </nav>
  )
}
