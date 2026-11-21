import { handle } from '@/lib/api/handle.js'
import { buyerFor } from '@/lib/shop/guestOrders.js'
import { confirmOrderPayment } from '@/lib/shop/orders.js'

// 토스 결제 승인. /order/success 화면이 successUrl의 값을 그대로 보냅니다.
// POST /api/payments/confirm { paymentKey, orderId, amount } → { orderId } | { error, code }
// 회원은 로그인 세션, 비회원은 주문할 때 받은 주문 쿠키로 본인 주문인지 확인합니다.

export const POST = handle(async (request) => {
  const body = await request.json().catch(() => ({}))
  const buyerId = await buyerFor(typeof body?.orderId === 'string' ? body.orderId : '')
  if (!buyerId) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const result = await confirmOrderPayment(buyerId, body ?? {})
  if (result.error) return Response.json({ error: result.error, code: result.code }, { status: result.status })
  return Response.json(result)
})
