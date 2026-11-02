'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from './auth.js'
import { useCart } from './cart.js'
import LoginModal from './LoginModal.jsx'
import SearchBox from './SearchBox.jsx'
import { ChevronIcon, LeafMark } from './Icons.jsx'

// '상품' 메뉴에 보여 줄 상품 수. 처음 메뉴를 열 때 /api/products(판매 중 상품, DB)에서 받아 옵니다.
const MENU_PRODUCTS = 8

const UTIL_LINKS = [
  { href: '/mypage', label: '마이페이지' },
]

export default function Header() {
  const pathname = usePathname()
  // 메뉴를 연 경로를 기억해 두면, 페이지를 이동했을 때 자동으로 닫힙니다.
  const [openedAt, setOpenedAt] = useState(null)
  const menuOpen = openedAt === pathname
  const menuRef = useRef(null)
  const { user, modalOpen, openModal, logout } = useAuth()
  const { count } = useCart()
  const [menuProducts, setMenuProducts] = useState(null)

  const toggleMenu = () => {
    setOpenedAt(menuOpen ? null : pathname)
    if (menuProducts) return
    fetch('/api/products?status=active')
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then(({ products }) =>
        setMenuProducts(
          products.slice(0, MENU_PRODUCTS).map((p) => ({
            id: p.slug,
            name: p.name,
            image: p.images?.[0]?.url ?? null,
            origin: p.facts?.origin ?? '',
          })),
        ),
      )
      .catch(() => setMenuProducts([]))
  }

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e) => {
      if (!menuRef.current?.contains(e.target)) setOpenedAt(null)
    }
    const onKey = (e) => e.key === 'Escape' && setOpenedAt(null)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  return (
    <header className="header">
      <div className="header__inner">
        <nav className="nav" aria-label="주요 메뉴">
          <Link href="/" className="logo" aria-label="윤주(주)농업회사법인 홈">
            <span className="logo__badge">
              <LeafMark className="logo__mark" />
            </span>
            <span className="logo__text">
              <strong>윤주(주)농업회사법인</strong>
              <small>YUNJU AGRICULTURE CO., LTD.</small>
            </span>
          </Link>

          <div className="nav__item" ref={menuRef}>
            <button
              type="button"
              className={`nav__link ${pathname.startsWith('/products') ? 'is-active' : ''}`}
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={toggleMenu}
            >
              상품
              <ChevronIcon className={`nav__chevron ${menuOpen ? 'is-open' : ''}`} />
            </button>

            {menuOpen && (
              <div className="mega" role="menu">
                <p className="mega__title">판매 중인 상품</p>
                {menuProducts?.length === 0 && <p className="mega__empty">아직 판매 중인 상품이 없어요.</p>}
                <ul className="mega__grid">
                  {(menuProducts ?? []).map((p) => (
                    <li key={p.id}>
                      <Link href={`/products/${p.id}`} className="mega__card" role="menuitem">
                        {p.image ? <img className="mega__img" src={p.image} alt="" loading="lazy" /> : <span className="mega__img" />}
                        <span className="mega__name">{p.name}</span>
                        <span className="mega__origin">{p.origin}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/products" className="mega__all">
                  전체 상품 보기 →
                </Link>
              </div>
            )}
          </div>

          <Link href="/about" className={`nav__link ${pathname === '/about' ? 'is-active' : ''}`}>
            기업 소개
          </Link>
          <Link href="/people" className={`nav__link ${pathname === '/people' ? 'is-active' : ''}`}>
            함께하는 사람들
          </Link>
        </nav>

        <SearchBox id="header-search" className="search--header" />

        <ul className="util-links">
          {user ? (
            <>
              <li>
                <button type="button" onClick={() => openModal()}>
                  {user.name}님
                </button>
              </li>
              <li>
                <button type="button" onClick={logout}>
                  로그아웃
                </button>
              </li>
            </>
          ) : (
            <>
              <li>
                <button type="button" onClick={() => openModal('login')}>
                  로그인
                </button>
              </li>
              <li>
                <button type="button" onClick={() => openModal('signup')}>
                  회원가입
                </button>
              </li>
            </>
          )}
          {UTIL_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={pathname === l.href ? 'page' : undefined}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/cart" className="cart-link" aria-label={`장바구니, ${count}개 담김`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="20" r="1.4" />
            <circle cx="18" cy="20" r="1.4" />
            <path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6" />
          </svg>
          {count > 0 && <span className="cart-link__count">{count}</span>}
        </Link>
      </div>

      {modalOpen && <LoginModal />}
    </header>
  )
}
