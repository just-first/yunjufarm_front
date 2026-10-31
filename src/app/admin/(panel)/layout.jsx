import Link from 'next/link'
import { LeafMark } from '@/components/Icons.jsx'
import AdminNav from './AdminNav.jsx'

// 로그인을 두지 않아 관리자 화면은 주소만 알면 누구나 열 수 있습니다.
// 인증은 Supabase Auth로 다시 붙일 예정입니다. (docs/db-schema.md)
export default function AdminPanelLayout({ children }) {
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
          </div>
        </div>
      </aside>
      <main className="admin-main">{children}</main>
    </div>
  )
}
