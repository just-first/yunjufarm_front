import { connection } from 'next/server'
import { getInquiries, getSettings } from '@/lib/admin/repo.js'
import InquiriesManager from './InquiriesManager.jsx'

export const metadata = { title: '문의 관리' }

export default async function AdminInquiriesPage({ searchParams }) {
  await connection()
  const [{ scope }, { inquiries, dbError, readAt }, settings] = await Promise.all([searchParams, getInquiries(), getSettings()])

  return (
    <InquiriesManager
      initialInquiries={inquiries}
      dbError={dbError}
      initialScope={typeof scope === 'string' ? scope : 'site'}
      now={readAt}
      replyLimitHours={settings.schedule.sellerReplyAlertHours}
    />
  )
}
