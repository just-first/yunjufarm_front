import { connection } from 'next/server'
import { getPayments } from '@/lib/admin/repo.js'
import PaymentsManager from './PaymentsManager.jsx'

export const metadata = { title: '결제·수익 관리' }

export default async function AdminPaymentsPage({ searchParams }) {
  await connection()
  const [{ status }, { payments, revenue, dbError }] = await Promise.all([searchParams, getPayments()])
  return (
    <PaymentsManager
      payments={payments}
      revenue={revenue}
      dbError={dbError}
      initialStatus={typeof status === 'string' ? status : 'all'}
      testMode={!process.env.TOSS_SECRET_KEY || process.env.TOSS_SECRET_KEY.startsWith('test_')}
    />
  )
}
