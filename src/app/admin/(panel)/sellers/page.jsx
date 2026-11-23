import { getSellers } from '@/lib/admin/repo.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'
import SellersManager from './SellersManager.jsx'

export const metadata = { title: '판매자 관리' }

export default async function AdminSellersPage({ searchParams }) {
  const [{ status }, { sellers, dbError }] = await Promise.all([searchParams, getSellers()])

  return (
    <SellersManager
      initialSellers={sellers}
      initialStatus={typeof status === 'string' ? status : 'all'}
      dbError={dbError}
      payoutEnabled={payoutEnabled()}
    />
  )
}
