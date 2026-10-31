import { ALERT_SOURCES } from '@/lib/admin/alerts.js'
import { getSettings } from '@/lib/admin/repo.js'
import SettingsForm from './SettingsForm.jsx'
import './settings.css'

export const metadata = { title: '설정' }

export default async function AdminSettingsPage() {
  const settings = await getSettings()
  // 알림 수신자가 고를 수 있는 알림 = 대시보드 "처리할 일" 항목
  const topics = ALERT_SOURCES.map(({ key, label }) => ({ key, label }))

  return (
    <>
      <SettingsForm initial={settings} topics={topics} />
    </>
  )
}
