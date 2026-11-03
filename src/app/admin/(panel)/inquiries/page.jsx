import { connection } from 'next/server'
import { getInquiries } from '@/lib/admin/repo.js'
import { getAlertRules } from '@/lib/settings/site.js'
import InquiriesManager from './InquiriesManager.jsx'

export const metadata = { title: '문의 관리' }

export default async function AdminInquiriesPage({ searchParams }) {
  await connection()
  const [{ scope }, { inquiries, dbError, readAt }, rules] = await Promise.all([searchParams, getInquiries(), getAlertRules()])

  return (
    <InquiriesManager
      initialInquiries={inquiries}
      dbError={dbError}
      initialScope={typeof scope === 'string' ? scope : 'site'}
      now={readAt}
      replyLimitHours={rules.unansweredAlertDays * 24}
    />
  )
}
