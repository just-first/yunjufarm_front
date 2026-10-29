import { requireAdmin } from '@/lib/admin/dal.js'
import { getInquiries, getSettings, TODAY } from '@/lib/admin/repo.js'
import InquiriesManager from './InquiriesManager.jsx'

export const metadata = { title: '문의 관리' }

export default async function AdminInquiriesPage({ searchParams }) {
  await requireAdmin()
  const [{ scope }, inquiries, settings] = await Promise.all([searchParams, getInquiries(), getSettings()])

  return (
    <InquiriesManager
      initialInquiries={inquiries}
      initialScope={typeof scope === 'string' ? scope : 'site'}
      now={`${TODAY}T12:00:00`}
      replyLimitHours={settings.schedule.sellerReplyAlertHours}
    />
  )
}
