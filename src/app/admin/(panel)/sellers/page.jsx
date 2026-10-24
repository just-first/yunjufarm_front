import { requireAdmin } from '@/lib/admin/dal.js'
import { getSellers } from '@/lib/admin/repo.js'
import SellersManager from './SellersManager.jsx'

export const metadata = { title: '판매자 관리' }

export default async function AdminSellersPage({ searchParams }) {
  await requireAdmin()
  const [{ status }, sellers] = await Promise.all([searchParams, getSellers()])

  return <SellersManager initialSellers={sellers} initialStatus={typeof status === 'string' ? status : 'all'} />
}
