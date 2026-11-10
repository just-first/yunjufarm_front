import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { createOrder, listMyOrders } from '@/lib/shop/orders.js'

// 구매자 주문 (로그인 회원만)
// GET  /api/orders   → { orders: [...] } 마이페이지 주문 목록 (src/lib/shop/orderView.js 모양)
// POST /api/orders   { items: [{productId, option, qty}], receiver: {name, phone, address, detail, memo}, expectedTotal }
//                    → { orderId, amount, orderName } 토스 결제창에 그대로 넘깁니다.

const login = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return login()
  return Response.json({ orders: await listMyOrders(user.id) })
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return login()
  const body = await request.json().catch(() => null)
  const result = await createOrder(user.id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
