import { getServerUser } from '@/lib/auth/serverSession.js'
import OrderForm from './OrderForm.jsx'
import '../market.css'

export const metadata = { title: '주문서', robots: { index: false } }

// 회원은 로그인한 채로, 로그인하지 않았으면 비회원 주문(주문자 정보 + 조회 비밀번호)으로 주문합니다.
// 상품 상세의 [바로 구매]는 ?buy=상품id&option=옵션&qty=수량 으로 들어오고, 그 외에는 장바구니 전체를 주문합니다.
export default async function OrderPage({ searchParams }) {
  const params = await searchParams
  const { buy, option, qty } = params
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => typeof v === 'string')).toString()
  const user = await getServerUser()
  const direct = buy && option ? { productId: buy, option, qty: Math.max(1, Number(qty) || 1) } : null

  if (!user) {
    const loginHref = `/?login=1&next=${encodeURIComponent(`/order${query ? `?${query}` : ''}`)}`
    return <OrderForm direct={direct} guest loginHref={loginHref} />
  }
  return <OrderForm direct={direct} customerKey={user.id} email={user.email ?? ''} />
}
