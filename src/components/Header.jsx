'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from './auth.js'
import { useCart } from './cart.js'
import LoginModal from './LoginModal.jsx'
import SearchBox from './SearchBox.jsx'
import { ChevronIcon, LeafMark } from './Icons.jsx'

// '상품' 메뉴에 보여 줄 상품 수. 처음 메뉴를 열 때 /api/products(판매 중 상품, DB)에서 받아 옵니다.
const MENU_PRODUCTS = 8

// 헤더의 펼침 메뉴(상품·내 계정) 공용. 메뉴를 연 경로를 기억해 두면 페이지를 이동했을 때 자동으로 닫히고,
// 메뉴 바깥을 누르거나 Esc를 눌러도 닫힙니다.
function useHeaderMenu(pathname, ref) {
  const [openedAt, setOpenedAt] = useState(null)
  const open = openedAt === pathname

  useEffect(() => {
    if (!open) return
    const onClick = (e) => {
      if (!ref.current?.contains(e.target)) setOpenedAt(null)
    }
    const onKey = (e) => e.key === 'Escape' && setOpenedAt(null)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, ref])

  return { open, toggle: () => setOpenedAt(open ? null : pathname), close: () => setOpenedAt(null) }
}

export default function Header() {
  const pathname = usePathname()
  const router = useRouter()
  const productMenuRef = useRef(null)
  const productMenu = useHeaderMenu(pathname, productMenuRef)
  const menuOpen = productMenu.open
  const userMenuRef = useRef(null)
  const userMenu = useHeaderMenu(pathname, userMenuRef)
  const { user, roles, modalOpen, openModal, logout } = useAuth()
  const { count } = useCart()
  const [menuProducts, setMenuProducts] = useState(null)

  const toggleMenu = () => {
    productMenu.toggle()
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

  // 로그아웃한 뒤 화면을 서버에서 다시 그려, 마이페이지·판매자 페이지처럼 로그인이 필요한 화면이면 밖으로 내보냅니다.
  const handleLogout = async () => {
    userMenu.close()
    await logout()
    router.refresh()
  }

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

          <div className="nav__item" ref={productMenuRef}>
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
            // 관리자는 회사 판매자 역할도 갖고 있어서 두 링크가 함께 보입니다.
            // 링크를 숨기는 것일 뿐이고, /seller·/admin은 서버에서 권한을 다시 확인합니다.
            <li className="user-menu" ref={userMenuRef}>
              <button type="button" aria-expanded={userMenu.open} aria-haspopup="true" onClick={userMenu.toggle}>
                {user.name || '회원'}님
                <ChevronIcon className={`nav__chevron user-menu__chevron ${userMenu.open ? 'is-open' : ''}`} />
              </button>
              {userMenu.open && (
                <div className="user-menu__list" role="menu">
                  <Link href="/mypage" role="menuitem">
                    마이페이지
                  </Link>
                  {roles.includes('seller') && (
                    <Link href="/seller" role="menuitem">
                      판매자 페이지로 가기
                    </Link>
                  )}
                  {roles.includes('admin') && (
                    <Link href="/admin" role="menuitem">
                      관리자 페이지로 가기
                    </Link>
                  )}
                  <button type="button" role="menuitem" className="user-menu__logout" onClick={handleLogout}>
                    로그아웃
                  </button>
                </div>
              )}
            </li>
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
