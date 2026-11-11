import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { cancelMyOrder, confirmMyOrder, getMyOrder, requestReturn } from '@/lib/shop/orders.js'

// 구매자 주문 하나
// GET   /api/orders/:id                              → { order }
// PATCH /api/orders/:id { action: 'cancel', reason } 보내기 전 주문 전체 취소 (토스 결제 취소 + 재고 복구)
// PATCH /api/orders/:id { action: 'return', reason } 받은 뒤 반품 신청 (관리자가 확인 후 환불)
// PATCH /api/orders/:id { action: 'confirm' }        배송 완료 주문 구매 확정
//   응답: { order } 바뀐 주문

const login = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async (request, { params }) => {
  const user = await getServerUser()
  if (!user) return login()
  const { id } = await params
  const order = await getMyOrder(user.id, id)
  if (!order) return Response.json({ error: '주문을 찾을 수 없어요.' }, { status: 404 })
  return Response.json({ order })
})

export const PATCH = handle(async (request, { params }) => {
  const user = await getServerUser()
  if (!user) return login()
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const run = { cancel: cancelMyOrder, return: requestReturn, confirm: confirmMyOrder }[body?.action]
  if (!run) return Response.json({ error: '잘못된 요청입니다.' }, { status: 400 })
  const result = await run(user.id, id, body.reason)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json({ order: await getMyOrder(user.id, id) })
})
