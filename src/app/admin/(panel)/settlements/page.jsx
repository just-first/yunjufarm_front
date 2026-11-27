import { connection } from 'next/server'
import { getSettlements } from '@/lib/admin/repo.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'
import SettlementsManager from './SettlementsManager.jsx'

export const metadata = { title: '정산 관리' }

export default async function AdminSettlementsPage({ searchParams }) {
  await connection()
  const [{ status }, { settlements, upcoming, payDay, dbError }] = await Promise.all([searchParams, getSettlements()])

  return (
    <SettlementsManager
      initialSettlements={settlements}
      initialStatus={typeof status === 'string' ? status : 'scheduled'}
      dbError={dbError}
      payoutEnabled={payoutEnabled()}
      upcoming={upcoming}
      payDay={payDay}
    />
  )
}
