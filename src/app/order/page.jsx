import OrderForm from './OrderForm.jsx'
import '../market.css'

export const metadata = { title: '주문서' }

// 상품 상세의 [바로 구매]는 ?buy=상품id&option=옵션&qty=수량 으로 들어오고, 그 외에는 장바구니 전체를 주문합니다.
export default async function OrderPage({ searchParams }) {
  const { buy, option, qty } = await searchParams
  const direct = buy && option ? { productId: buy, option, qty: Math.max(1, Number(qty) || 1) } : null

  return <OrderForm direct={direct} />
}
