import { requireAdmin } from '@/lib/admin/dal.js'
import { getSettlements } from '@/lib/admin/repo.js'
import SettlementsManager from './SettlementsManager.jsx'

export const metadata = { title: '정산 관리' }

export default async function AdminSettlementsPage({ searchParams }) {
  await requireAdmin()
  const [{ status }, settlements] = await Promise.all([searchParams, getSettlements()])

  return (
    <SettlementsManager
      initialSettlements={settlements}
      initialStatus={typeof status === 'string' ? status : 'scheduled'}
    />
  )
}
