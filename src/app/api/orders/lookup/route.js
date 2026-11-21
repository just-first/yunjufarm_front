import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { rememberGuestOrder, verifyGuestOrder } from '@/lib/shop/guestOrders.js'
import { getMyOrder, loadGroup } from '@/lib/shop/orders.js'

// 비회원 주문 조회
// POST /api/orders/lookup { orderId, password } → { order } (맞으면 이 브라우저에 주문 쿠키를 줍니다)

const notFound = () => Response.json({ error: '주문번호나 비밀번호가 맞지 않아요.' }, { status: 404 })

export const POST = handle(async (request) => {
  const body = await request.json().catch(() => ({}))
  const orderId = typeof body?.orderId === 'string' ? body.orderId.trim().toUpperCase() : ''
  const blocked = await takeQuota(request, 'guestLookup')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })
  if (!(await verifyGuestOrder(orderId, body?.password))) return notFound()

  const group = await loadGroup(orderId)
  const order = await getMyOrder(group.buyer_id, orderId)
  // 결제하지 않고 떠난 주문은 보여 주지 않습니다.
  if (!order) return notFound()
  await rememberGuestOrder(orderId)
  return Response.json({ order })
})
