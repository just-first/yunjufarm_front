import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { LeafMark } from '@/components/Icons.jsx'
import { ADMIN_ACCESS_COOKIE, getAdminUser } from '@/lib/admin/session.js'
import AdminNav from './AdminNav.jsx'
import AdminBackButton from './AdminBackButton.jsx'
import AdminLogoutButton from './AdminLogoutButton.jsx'

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />
  </svg>
)

// /api/auth/admin/login이 심어준 쿠키를 서버에서 검증합니다 — 버튼을 숨기는 게 아니라
// 이 레이아웃 아래의 모든 /admin 화면이 실제로 렌더링되기 전에 막습니다. /admin/login은
// 이 (panel) 그룹 밖에 있어 이 가드를 거치지 않으므로, 통과 못 하면 그쪽으로 보냅니다.
export default async function AdminPanelLayout({ children }) {
  const token = (await cookies()).get(ADMIN_ACCESS_COOKIE)?.value
  const admin = await getAdminUser(token)
  if (!admin) redirect('/admin/login')

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <Link href="/admin" className="admin-side__brand">
          <LeafMark className="logo__mark" />
          윤주 관리자
        </Link>
        <AdminNav />
        <div className="admin-side__foot">
          <div className="admin-side__actions">
            <Link href="/" className="admin-site-btn admin-site-btn--side">
              <HomeIcon />
              사이트 보기
            </Link>
            <AdminLogoutButton />
          </div>
        </div>
      </aside>
      <main className="admin-main">
        {/* 맨 위 줄: 왼쪽 '이전 화면', 오른쪽 '사이트 보기' (사이드바 아래 링크를 못 찾는 분이 많아 위에도 둡니다) */}
        <div className="admin-topbar">
          <AdminBackButton />
          <Link href="/" className="admin-site-btn">
            <HomeIcon />
            사이트 보기
          </Link>
        </div>
        {children}
      </main>
    </div>
  )
}
