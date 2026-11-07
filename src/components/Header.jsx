'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from './auth.js'
import { useCart } from './cart.js'
import LoginModal from './LoginModal.jsx'
import SearchBox from './SearchBox.jsx'
import { ChevronIcon, LeafMark } from './Icons.jsx'

// '상품'에 마우스를 올리면 펼쳐지는 세부 메뉴. 분류 링크는 상품 목록에서 그 종류를 고른 채로 엽니다.
const PRODUCT_MENU = [
  {
    title: '농산물',
    icon: <path d="M20 4C11 4 5 9 5 16c0 1.5.4 2.8 1 4M20 4c1 9-3 15-10 15-1.5 0-2.8-.3-4-1M20 4 9 15" />,
    links: [
      { href: '/products?category=produce', label: '농산물 전체' },
      { href: '/#season', label: '이달의 제철상품' },
    ],
  },
  {
    title: '선물세트',
    icon: <path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1.5S10 7 12 7c2 0 5-.5 5-1.5S13.5 4 12 7" />,
    links: [{ href: '/products?category=set', label: '선물세트 전체' }],
  },
  {
    title: '가공식품',
    icon: <path d="M9 3h6M10 3v3l-3 3v10a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9l-3-3V3M7 13h10" />,
    links: [
      { href: '/products?category=base', label: '가공식품 전체' },
      { href: '/#processed', label: '과일 농축액 베이스' },
      { href: '/support', label: '카페·대량 구매 문의' },
    ],
  },
  {
    title: '둘러보기',
    icon: <path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6M9 20h.01M18 20h.01" />,
    links: [
      { href: '/products', label: '전체 상품' },
      { href: '/people', label: '천안 농부 상점' },
      { href: '/cart', label: '장바구니' },
    ],
  },
]

// 마우스가 메뉴와 패널 사이를 지나가는 동안 닫히지 않게 잠깐 기다립니다.
const CLOSE_DELAY = 150

// 상품 세부 메뉴의 열림 상태. 마우스를 올리거나 키보드로 들어오면 열고, 벗어나거나 Esc·링크를 누르면 닫습니다.
function useHoverMenu(pathname, itemRef, panelRef) {
  const [open, setOpen] = useState(false)
  const [lastPath, setLastPath] = useState(pathname)
  const timer = useRef(null)

  // 페이지를 옮기면 닫습니다. (렌더 중에 고쳐 깜빡임을 막습니다 — FloatingButtons와 같은 방식)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => () => clearTimeout(timer.current), [])

  const show = () => {
    clearTimeout(timer.current)
    setOpen(true)
  }
  const hide = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY)
  }
  // 키보드로 메뉴와 패널 바깥으로 나가면 닫습니다.
  const blur = (e) => {
    const to = e.relatedTarget
    if (!itemRef.current?.contains(to) && !panelRef.current?.contains(to)) hide()
  }
  return { open, show, hide, blur, close: () => setOpen(false) }
}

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
  const productItemRef = useRef(null)
  const productPanelRef = useRef(null)
  const productMenu = useHoverMenu(pathname, productItemRef, productPanelRef)
  const userMenuRef = useRef(null)
  const userMenu = useHeaderMenu(pathname, userMenuRef)
  const { user, roles, modalOpen, openModal, logout } = useAuth()
  const { count } = useCart()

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

          <div
            className="nav__item"
            ref={productItemRef}
            onMouseEnter={productMenu.show}
            onMouseLeave={productMenu.hide}
            onFocus={productMenu.show}
            onBlur={productMenu.blur}
          >
            <Link
              href="/products"
              className={`nav__link nav__link--mega ${pathname.startsWith('/products') ? 'is-active' : ''} ${productMenu.open ? 'is-open' : ''}`}
              aria-expanded={productMenu.open}
              aria-controls="product-menu"
            >
              상품
              <ChevronIcon className={`nav__chevron ${productMenu.open ? 'is-open' : ''}`} />
            </Link>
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

      <div
        id="product-menu"
        className={`mega ${productMenu.open ? 'is-open' : ''}`}
        ref={productPanelRef}
        onMouseEnter={productMenu.show}
        onMouseLeave={productMenu.hide}
        onFocus={productMenu.show}
        onBlur={productMenu.blur}
        inert={!productMenu.open}
      >
        <ul className="mega__cols">
          {PRODUCT_MENU.map((col, i) => (
            <li key={col.title} className="mega__col" style={{ '--i': i }}>
              <span className="mega__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {col.icon}
                </svg>
              </span>
              <p className="mega__title">{col.title}</p>
              {col.links.map((l) => (
                <Link key={l.href} href={l.href} className="mega__link" onClick={productMenu.close}>
                  {l.label}
                </Link>
              ))}
            </li>
          ))}
        </ul>
      </div>

      {modalOpen && <LoginModal />}
    </header>
  )
}
