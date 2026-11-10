import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { confirmOrderPayment } from '@/lib/shop/orders.js'

// 토스 결제 승인. /order/success 화면이 successUrl의 값을 그대로 보냅니다.
// POST /api/payments/confirm { paymentKey, orderId, amount } → { orderId } | { error, code }

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const result = await confirmOrderPayment(user.id, body ?? {})
  if (result.error) return Response.json({ error: result.error, code: result.code }, { status: result.status })
  return Response.json(result)
})
