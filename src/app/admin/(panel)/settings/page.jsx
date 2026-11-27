import { connection } from 'next/server'
import { ALERT_SOURCES } from '@/lib/admin/alerts.js'
import { getSettings } from '@/lib/admin/repo.js'
import { alimtalkStatus } from '@/lib/notify/alimtalk.js'
import SettingsForm from './SettingsForm.jsx'
import './settings.css'

export const metadata = { title: '설정' }

export default async function AdminSettingsPage() {
  await connection()
  const { settings, dbError } = await getSettings()
  // 알림 수신자가 고를 수 있는 알림 = 대시보드 "처리할 일" 항목
  const topics = ALERT_SOURCES.map(({ key, label }) => ({ key, label }))

  if (!settings) {
    return (
      <p className="admin-mock" role="alert">
        <strong>설정을 불러오지 못했습니다.</strong> {dbError}
      </p>
    )
  }
  return <SettingsForm initial={settings} topics={topics} alimtalk={alimtalkStatus()} />
}
