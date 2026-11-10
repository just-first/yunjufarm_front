import { connection } from 'next/server'
import { getOrders } from '@/lib/admin/repo.js'
import OrdersManager from './OrdersManager.jsx'

export const metadata = { title: '주문 관리' }

export default async function AdminOrdersPage({ searchParams }) {
  await connection()
  const [{ status }, { orders, delayAlertDays, dbError }] = await Promise.all([searchParams, getOrders()])

  // 대시보드의 "환불·분쟁" 알림은 ?status=dispute로 들어옵니다.
  const initialTab = status === 'dispute' ? 'action' : typeof status === 'string' ? status : 'all'
  return <OrdersManager initialOrders={orders} initialTab={initialTab} delayAlertDays={delayAlertDays} dbError={dbError} />
}
