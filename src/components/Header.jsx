'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from './auth.js'
import { useCart } from './cart.js'
import LoginModal from './LoginModal.jsx'
import SearchBox from './SearchBox.jsx'
import { LeafMark, UserIcon } from './Icons.jsx'

// 상단바: 안내 띠(로그인·고객센터) / 로고·검색·아이콘 / 분류 메뉴 세 줄.
// 스크롤하면 위 두 줄은 올라가고 분류 메뉴 줄만 화면 위에 붙어 있습니다. (globals.css .header)

// '전체 카테고리' 메뉴에 보여 줄 상품 수. 처음 메뉴를 열 때 /api/products(판매 중 상품, DB)에서 받아 옵니다.
const MENU_PRODUCTS = 10

// 분류 메뉴. 상품 분류는 상품 목록의 ?category= 탭으로 바로 엽니다.
// (주소의 ?category=를 읽으려면 useSearchParams가 필요해 모든 페이지가 Suspense를 타야 하므로, 상품 분류는 강조하지 않습니다.)
const NAV_LINKS = [
  { href: '/products?category=produce', label: '농산물' },
  { href: '/products?category=set', label: '선물세트' },
  { href: '/products?category=base', label: '가공식품' },
  { href: '/people', label: '생산자 소개', match: (p) => p.startsWith('/people') },
  { href: '/about', label: '기업 소개', match: (p) => p === '/about' },
  { href: '/support', label: '고객센터', match: (p) => p === '/support' },
]

// 펼침 메뉴. 메뉴를 연 경로를 기억해 두면 페이지를 이동했을 때 자동으로 닫히고,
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

  return { open, toggle: () => setOpenedAt(open ? null : pathname) }
}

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
  const menuRef = useRef(null)
  const menu = useHeaderMenu(pathname, menuRef)
  const { user, roles, modalOpen, openModal, logout } = useAuth()
  const { count } = useCart()
  const [menuProducts, setMenuProducts] = useState(null)

  const toggleMenu = () => {
    menu.toggle()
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
        <Link href="/" className="logo" aria-label="윤주 로컬마켓 홈">
          <LeafMark className="logo__mark" />
          <span className="logo__text">
            <strong>윤주 로컬마켓</strong>
            <small>윤주(주)농업회사법인</small>
          </span>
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
          <div className="nav__item" ref={menuRef}>
            <button type="button" className="nav__all" aria-expanded={menu.open} aria-haspopup="true" onClick={toggleMenu}>
              <MenuIcon />
              전체 상품
            </button>

            {menu.open && (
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

          <ul className="nav">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={`nav__link ${l.match?.(pathname) ? 'is-active' : ''}`}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {modalOpen && <LoginModal />}
    </header>
  )
}
