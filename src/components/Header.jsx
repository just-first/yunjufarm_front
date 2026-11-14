'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from './auth.js'
import { useCart } from './cart.js'
import LoginModal from './LoginModal.jsx'
import SearchBox from './SearchBox.jsx'
import { UserIcon } from './Icons.jsx'

// 상단바: 안내 띠(로그인·고객센터) / 로고·검색·아이콘 / 분류 메뉴 세 줄.
// 스크롤하면 위 두 줄은 올라가고 분류 메뉴 줄만 화면 위에 붙어 있습니다. (globals.css .header)

// '상품'에 마우스를 올리면 펼쳐지는 세부 메뉴. 분류 링크는 상품 목록에서 그 종류를 고른 채로 엽니다.
const PRODUCT_MENU = [
  {
    title: '농산물',
    links: [
      { href: '/products?category=produce', label: '농산물 전체' },
      { href: '/#season', label: '이달의 제철상품' },
    ],
  },
  {
    title: '선물세트',
    links: [{ href: '/products?category=set', label: '선물세트 전체' }],
  },
  {
    title: '가공식품',
    links: [
      { href: '/products?category=base', label: '가공식품 전체' },
      { href: '/#processed', label: '과일 농축액 베이스' },
      { href: '/support', label: '카페·대량 구매 문의' },
    ],
  },
  {
    title: '둘러보기',
    links: [
      { href: '/products', label: '전체 상품' },
      { href: '/people', label: '천안 농부 상점' },
      { href: '/cart', label: '장바구니' },
    ],
  },
]

// '전체 상품'에 마우스를 올리면 펼쳐지는 사진 바로가기. ('카테고리'는 글자 목록, 이쪽은 사진 칸)
const ALL_PRODUCTS_MENU = [
  { href: '/products', label: '전체 상품', image: '/images/market.jpg' },
  { href: '/products?category=produce', label: '농산물', image: '/images/hero-apple.jpg' },
  { href: '/products?category=set', label: '선물세트', image: '/images/pear.jpg' },
  { href: '/products?category=base', label: '가공식품', image: '/images/juice-pear.jpg' },
  { href: '/#season', label: '이달의 제철', image: '/images/hero-strawberry.jpg' },
]

// 마우스가 메뉴와 패널 사이를 지나가는 동안 닫히지 않게 잠깐 기다립니다.
const CLOSE_DELAY = 150

// 상품 세부 메뉴의 열림 상태. 마우스를 올리거나 키보드로 들어오면 열고, 벗어나거나 Esc·링크를 누르면 닫습니다.
// itemRefs: 메뉴를 여는 칸들('카테고리', '전체 상품'). 이 칸들과 패널 사이를 오가는 동안은 닫지 않습니다.
function useHoverMenu(pathname, itemRefs, panelRef) {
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
    if (!itemRefs.some((ref) => ref.current?.contains(to)) && !panelRef.current?.contains(to)) hide()
  }
  return { open, show, hide, blur, close: () => setOpen(false) }
}

// 분류 메뉴 줄의 링크. 현재 페이지와 맞는 칸을 강조합니다.
const NAV_LINKS = [
  // 농산물·선물세트·가공식품은 한 칸으로 합쳤습니다. 분류는 상품 목록의 칩과 '카테고리' 메뉴에서 고릅니다.
  { href: '/products', label: '전체 상품', match: (p) => p.startsWith('/products'), menu: true },
  { href: '/people', label: '생산자 소개', match: (p) => p.startsWith('/people') },
  { href: '/about', label: '기업 소개', match: (p) => p === '/about' },
  { href: '/support', label: '고객센터', match: (p) => p === '/support' },
]

const HeartIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
)

const CartIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <circle cx="9" cy="20" r="1.4" />
    <circle cx="18" cy="20" r="1.4" />
    <path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6" />
  </svg>
)

const MenuIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
)

export default function Header() {
  const pathname = usePathname()
  const router = useRouter()
  // '카테고리'(글자 목록)와 '전체 상품'(사진 바로가기)은 서로 다른 메뉴입니다. 하나를 열면 다른 하나는 닫습니다.
  const productItemRef = useRef(null)
  const productPanelRef = useRef(null)
  const productMenu = useHoverMenu(pathname, [productItemRef], productPanelRef)
  const allItemRef = useRef(null)
  const allPanelRef = useRef(null)
  const allMenu = useHoverMenu(pathname, [allItemRef], allPanelRef)
  const triggers = (menu, other) => ({
    onMouseEnter: () => {
      other.close()
      menu.show()
    },
    onMouseLeave: menu.hide,
    onFocus: () => {
      other.close()
      menu.show()
    },
    onBlur: menu.blur,
  })
  const productTriggers = triggers(productMenu, allMenu)
  const allTriggers = triggers(allMenu, productMenu)
  const { user, roles, modalOpen, openModal, logout } = useAuth()
  const { count } = useCart()

  // 로그아웃한 뒤 화면을 서버에서 다시 그려, 마이페이지·판매자 페이지처럼 로그인이 필요한 화면이면 밖으로 내보냅니다.
  const handleLogout = async () => {
    await logout()
    router.refresh()
  }

  // 로그인이 필요한 아이콘(찜·마이페이지)은 로그인 전이면 로그인 창을 엽니다.
  const needLogin = (e) => {
    if (user) return
    e.preventDefault()
    openModal('login')
  }

  return (
    <header className="header">
      <div className="header__top">
        <div className="header__wrap">
          <p>천안 농가가 직접 보내는 로컬푸드</p>
          <ul className="util-links">
            {user ? (
              <>
                <li>
                  <span className="util-links__name">{user.name || '회원'}님</span>
                </li>
                {/* 링크를 숨기는 것일 뿐이고, /seller·/admin은 서버에서 권한을 다시 확인합니다. */}
                {roles.includes('seller') && (
                  <li>
                    <Link href="/seller">판매자 센터</Link>
                  </li>
                )}
                {roles.includes('admin') && (
                  <li>
                    <Link href="/admin">관리자</Link>
                  </li>
                )}
                <li>
                  <button type="button" onClick={handleLogout}>
                    로그아웃
                  </button>
                </li>
              </>
            ) : (
              <>
                <li>
                  <button type="button" onClick={() => openModal('signup')}>
                    회원가입
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openModal('login')}>
                    로그인
                  </button>
                </li>
              </>
            )}
            <li>
              <Link href="/orders">주문조회</Link>
            </li>
            <li>
              <Link href="/support">고객센터</Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="header__main header__wrap">
        <Link href="/" className="logo logo--img">
          <img src="/images/logo.png" alt="윤주(주)농업회사법인 홈" width="1255" height="220" />
        </Link>

        <SearchBox id="header-search" className="search--header" />

        <nav className="header__icons" aria-label="내 메뉴">
          <Link href="/mypage?tab=wish" className="header__icon" onClick={needLogin}>
            <HeartIcon />
            <span>찜</span>
          </Link>
          <Link href="/cart" className="header__icon" aria-label={`장바구니, ${count}개 담김`}>
            <CartIcon />
            {count > 0 && <span className="header__count">{count}</span>}
            <span aria-hidden="true">장바구니</span>
          </Link>
          {/* 마이페이지는 로그인한 뒤에만 보입니다. */}
          {user && (
            <Link href="/mypage" className="header__icon">
              <UserIcon />
              <span>마이페이지</span>
            </Link>
          )}
        </nav>
      </div>

      <nav className="header__nav" aria-label="주요 메뉴">
        <div className="header__wrap">
          <div
            className="nav__item"
            ref={productItemRef}
            {...productTriggers}
          >
            {/* 마우스를 올리면 아래로 분류 메뉴가 펼쳐지고, 누르면 전체 상품 페이지로 갑니다. */}
            <Link href="/products" className="nav__all" aria-expanded={productMenu.open} aria-controls="product-menu">
              <MenuIcon />
              카테고리
            </Link>
          </div>

          <ul className="nav">
            {NAV_LINKS.map((l) => (
              <li key={l.href} {...(l.menu ? { ref: allItemRef, ...allTriggers } : {})}>
                <Link
                  href={l.href}
                  className={`nav__link ${l.match?.(pathname) ? 'is-active' : ''}`}
                  {...(l.menu ? { 'aria-expanded': allMenu.open, 'aria-controls': 'all-products-menu' } : {})}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div
        id="product-menu"
        className={`mega ${productMenu.open ? 'is-open' : ''}`}
        ref={productPanelRef}
        {...productTriggers}
        inert={!productMenu.open}
      >
        <ul className="mega__cols">
          {PRODUCT_MENU.map((col, i) => (
            <li key={col.title} className="mega__col" style={{ '--i': i }}>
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

      <div
        id="all-products-menu"
        className={`mega mega--tiles ${allMenu.open ? 'is-open' : ''}`}
        ref={allPanelRef}
        {...allTriggers}
        inert={!allMenu.open}
      >
        <ul className="mega__tiles">
          {ALL_PRODUCTS_MENU.map((t, i) => (
            <li key={t.href} className="mega__col" style={{ '--i': i }}>
              <Link href={t.href} className="mega__tile" onClick={allMenu.close}>
                <img src={t.image} alt="" loading="lazy" />
                <span>{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {modalOpen && <LoginModal />}
    </header>
  )
}
