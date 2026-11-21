import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { LeafMark } from '@/components/Icons.jsx'
import { ADMIN_ACCESS_COOKIE, getAdminUser } from '@/lib/admin/session.js'
import AdminNav from './AdminNav.jsx'
import AdminBackButton from './AdminBackButton.jsx'
import AdminLogoutButton from './AdminLogoutButton.jsx'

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
            <Link href="/" className="admin-side__link">
              사이트 보기
            </Link>
            <AdminLogoutButton />
          </div>
        </div>
      </aside>
      <main className="admin-main">
        <AdminBackButton />
        {children}
      </main>
    </div>
  )
}
