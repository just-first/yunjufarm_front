import Link from 'next/link'
import { requireUser } from '@/lib/auth/serverSession.js'
import { getMyOrder } from '@/lib/shop/orders.js'
import OrderComplete from './OrderComplete.jsx'
import '../../market.css'

export const metadata = { title: '주문 완료', robots: { index: false } }

// 주문 상세. 결제가 끝난 뒤, 그리고 마이페이지 [상세 보기]에서 옵니다. 본인 주문만 보입니다.
export default async function OrderCompletePage({ searchParams }) {
  const { id = '' } = await searchParams
  const user = await requireUser(`/order/complete?id=${encodeURIComponent(id)}`)
  const order = await getMyOrder(user.id, id)

  if (!order) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty">
          <p>주문 정보를 찾을 수 없어요.</p>
          <Link href="/mypage#orders" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            마이페이지 주문 내역 보기
          </Link>
        </div>
      </div>
    )
  }
  return <OrderComplete order={order} />
}
