import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/dal.js'
import { findMenu } from '../../menu.js'
import ComingSoon from '../ComingSoon.jsx'

export const metadata = { title: '설정' }

export default async function AdminSettingsPage() {
  await requireAdmin()

  return (
    <ComingSoon menu={findMenu('settings')}>
      <section className="admin-panel">
        <h2>사용 가능</h2>
        <div className="admin-cards">
          <Link href="/admin/settings/accounts" className="admin-card">
            <span className="admin-card__label">관리자 계정</span>
            <span className="admin-card__hint">관리자 추가·삭제, 내 비밀번호 변경</span>
          </Link>
        </div>
      </section>
    </ComingSoon>
  )
}
