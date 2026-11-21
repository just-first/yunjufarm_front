import { redirect } from 'next/navigation'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { buyerFor, guestOrderId } from '@/lib/shop/guestOrders.js'
import { getMyOrder } from '@/lib/shop/orders.js'
import GuestOrderLookup from './GuestOrderLookup.jsx'
import '../market.css'

export const metadata = { title: '주문조회' }

// 주문조회. 회원은 마이페이지 주문 내역으로 보내고, 비회원은 주문번호+비밀번호로 조회합니다.
// 이 브라우저에서 방금 비회원 주문을 했거나 조회했으면(주문 쿠키) 그 주문을 바로 보여 줍니다.
export default async function OrdersPage() {
  if (await getServerUser()) redirect('/mypage#orders')
  const id = await guestOrderId()
  const buyerId = id ? await buyerFor(id) : null
  const order = buyerId ? await getMyOrder(buyerId, id) : null
  return <GuestOrderLookup initialOrder={order} />
}
