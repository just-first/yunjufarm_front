import { requireUser } from '@/lib/auth/serverSession.js'
import OrderForm from './OrderForm.jsx'
import '../market.css'

export const metadata = { title: '주문서', robots: { index: false } }

// 주문은 로그인한 회원만 합니다. 로그인하지 않았으면 로그인 창을 열고, 로그인하면 이 주소로 돌아옵니다.
// 상품 상세의 [바로 구매]는 ?buy=상품id&option=옵션&qty=수량 으로 들어오고, 그 외에는 장바구니 전체를 주문합니다.
export default async function OrderPage({ searchParams }) {
  const params = await searchParams
  const { buy, option, qty } = params
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => typeof v === 'string')).toString()
  const user = await requireUser(`/order${query ? `?${query}` : ''}`)
  const direct = buy && option ? { productId: buy, option, qty: Math.max(1, Number(qty) || 1) } : null

  return <OrderForm direct={direct} customerKey={user.id} email={user.email ?? ''} />
}
