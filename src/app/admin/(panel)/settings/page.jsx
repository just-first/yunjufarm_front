import Link from 'next/link'
import { ALERT_SOURCES } from '@/lib/admin/alerts.js'
import { requireAdmin } from '@/lib/admin/dal.js'
import { getSettings } from '@/lib/admin/repo.js'
import SettingsForm from './SettingsForm.jsx'
import './settings.css'

export const metadata = { title: '설정' }

export default async function AdminSettingsPage() {
  await requireAdmin()
  const settings = await getSettings()
  // 알림 수신자가 고를 수 있는 알림 = 대시보드 "처리할 일" 항목
  const topics = ALERT_SOURCES.map(({ key, label }) => ({ key, label }))

  return (
    <>
      <SettingsForm initial={settings} topics={topics} />

      <section className="admin-panel">
        <h2>관리자 계정</h2>
        <div className="admin-cards">
          <Link href="/admin/settings/accounts" className="admin-card">
            <span className="admin-card__label">관리자 계정</span>
            <span className="admin-card__hint">관리자 추가·삭제, 내 비밀번호 변경</span>
          </Link>
        </div>
      </section>
    </>
  )
}
