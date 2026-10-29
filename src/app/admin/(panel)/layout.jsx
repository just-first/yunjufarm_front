import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/dal.js'
import { LeafMark } from '@/components/Icons.jsx'
import { logoutAction } from '../actions.js'
import AdminNav from './AdminNav.jsx'

// 레이아웃은 화면을 옮겨도 다시 그려지지 않으므로, 여기서는 이름 표시용으로만 계정을 읽습니다.
// 권한 확인은 각 page.jsx와 actions.js에서 requireAdmin()으로 따로 합니다.
export default async function AdminPanelLayout({ children }) {
  const admin = await requireAdmin()

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <Link href="/admin" className="admin-side__brand">
          <LeafMark className="logo__mark" />
          윤주 관리자
        </Link>
        <AdminNav />
        <div className="admin-side__foot">
          <p className="admin-side__me">
            <strong>{admin.name}</strong>
            <span>{admin.loginId}</span>
          </p>
          <div className="admin-side__actions">
            <Link href="/" className="admin-side__link">
              사이트 보기
            </Link>
            <form action={logoutAction}>
              <button className="admin-side__link">로그아웃</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="admin-main">{children}</main>
    </div>
  )
}
