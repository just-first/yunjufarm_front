import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { products } from '../data/products.js'
import { useAuth } from './auth.js'
import LoginModal from './LoginModal.jsx'
import { ChevronIcon, UserIcon } from './Icons.jsx'

export default function Header() {
  const { pathname } = useLocation()
  // 메뉴를 연 경로를 기억해 두면, 페이지를 이동했을 때 자동으로 닫힙니다.
  const [openedAt, setOpenedAt] = useState(null)
  const menuOpen = openedAt === pathname
  const menuRef = useRef(null)
  const { user, modalOpen, openModal } = useAuth()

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
          <Link to="/" className="logo" aria-label="윤주 홈">
            <span className="logo__leaf" aria-hidden="true">🌱</span>
            윤주
          </Link>

          <div className="nav__item" ref={menuRef}>
            <button
              type="button"
              className={`nav__link ${pathname.startsWith('/products') ? 'is-active' : ''}`}
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => setOpenedAt(menuOpen ? null : pathname)}
            >
              상품
              <ChevronIcon className={`nav__chevron ${menuOpen ? 'is-open' : ''}`} />
            </button>

            {menuOpen && (
              <div className="mega" role="menu">
                <p className="mega__title">많이 찾는 농산물</p>
                <ul className="mega__grid">
                  {products.map((p) => (
                    <li key={p.id}>
                      <Link to={`/products/${p.id}`} className="mega__card" role="menuitem">
                        <span className="mega__emoji" style={{ background: p.tone }}>
                          {p.emoji}
                        </span>
                        <span className="mega__name">{p.name}</span>
                        <span className="mega__origin">{p.origin}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link to="/products" className="mega__all">
                  전체 상품 보기 →
                </Link>
              </div>
            )}
          </div>

          <NavLink to="/about" className="nav__link">
            기업 소개
          </NavLink>
          <NavLink to="/people" className="nav__link">
            함께하는 사람들
          </NavLink>
        </nav>

        <button
          type="button"
          className={`user-btn ${user ? 'is-logged-in' : ''}`}
          onClick={openModal}
          aria-label={user ? `${user.name}님 계정` : '로그인'}
        >
          <UserIcon />
          {user && <span className="user-btn__name">{user.name}님</span>}
        </button>
      </div>

      {modalOpen && <LoginModal />}
    </header>
  )
}
