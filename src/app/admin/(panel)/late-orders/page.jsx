import { connection } from 'next/server'
import { autoCancelDays, listLateOrders, summarizeLate } from '@/lib/admin/lateOrders.js'
import LateOrders from './LateOrders.jsx'

export const metadata = { title: '발송 지연' }

export default async function AdminLateOrdersPage() {
  await connection()
  let orders = []
  let dbError = null
  try {
    orders = await listLateOrders()
  } catch (error) {
    console.error('[admin] 발송 지연 목록을 읽지 못했습니다', error.message)
    dbError = error.message
  }
  const days = autoCancelDays()
  return <LateOrders initialOrders={orders} summary={summarizeLate(orders, days)} autoDays={days} dbError={dbError} />
}
