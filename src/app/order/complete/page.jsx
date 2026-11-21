import Link from 'next/link'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { buyerFor, guestOrderId } from '@/lib/shop/guestOrders.js'
import { getMyOrder } from '@/lib/shop/orders.js'
import OrderComplete from './OrderComplete.jsx'
import '../../market.css'

export const metadata = { title: '주문 완료', robots: { index: false } }

// 주문 상세. 결제가 끝난 뒤, 마이페이지 [상세 보기], 비회원 주문 조회에서 옵니다. 본인 주문만 보입니다.
export default async function OrderCompletePage({ searchParams }) {
  const { id = '' } = await searchParams
  const buyerId = await buyerFor(id)
  const order = buyerId ? await getMyOrder(buyerId, id) : null
  const member = Boolean(await getServerUser())
  const guest = !member && (await guestOrderId()) === id

  if (!order) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty">
          <p>주문 정보를 찾을 수 없어요.</p>
          <Link href={member ? '/mypage#orders' : '/orders'} className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            {member ? '마이페이지 주문 내역 보기' : '비회원 주문 조회'}
          </Link>
        </div>
      </div>
    )
  }
  return <OrderComplete order={order} guest={guest} />
}
