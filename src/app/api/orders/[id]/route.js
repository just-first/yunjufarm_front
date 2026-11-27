import { handle } from '@/lib/api/handle.js'
import { buyerFor } from '@/lib/shop/guestOrders.js'
import { cancelMyOrder, confirmMyOrder, getMyOrder, requestReturn } from '@/lib/shop/orders.js'

// 구매자 주문 하나 (회원은 로그인 세션, 비회원은 주문 쿠키로 확인 — src/lib/shop/guestOrders.js)
// GET   /api/orders/:id                              → { order }
// PATCH /api/orders/:id { action: 'cancel', reason } 보내기 전 주문 전체 취소 (토스 결제 취소 + 재고 복구)
// PATCH /api/orders/:id { action: 'return', reason, images?, want?: 'refund' | 'exchange' } 받은 뒤 반품 신청 (관리자가 확인 후 환불). images: /api/uploads/images(kind=review)로 올린 사진 주소 최대 3장
// PATCH /api/orders/:id { action: 'confirm' }        배송 완료 주문 구매 확정
//   응답: { order } 바뀐 주문

const login = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async (request, { params }) => {
  const { id } = await params
  const buyerId = await buyerFor(id)
  if (!buyerId) return login()
  const order = await getMyOrder(buyerId, id)
  if (!order) return Response.json({ error: '주문을 찾을 수 없어요.' }, { status: 404 })
  return Response.json({ order })
})

export const PATCH = handle(async (request, { params }) => {
  const { id } = await params
  const buyerId = await buyerFor(id)
  if (!buyerId) return login()
  const body = await request.json().catch(() => ({}))
  const run = { cancel: cancelMyOrder, return: requestReturn, confirm: confirmMyOrder }[body?.action]
  if (!run) return Response.json({ error: '잘못된 요청입니다.' }, { status: 400 })
  const result = await run(buyerId, id, body.reason, body.images, body.want)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json({ order: await getMyOrder(buyerId, id) })
})
