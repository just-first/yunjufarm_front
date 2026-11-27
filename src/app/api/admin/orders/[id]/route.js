import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { adminOrderAction } from '@/lib/admin/orders.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 주문 관리 (판매자 주문 한 건)
// PATCH /api/admin/orders/:id
//   { action: 'ship', carrier, trackingNo }   판매자 대신 발송
//   { action: 'deliver' }                     배송 완료
//   { action: 'cancel', reason }              보내기 전 취소 + 토스 부분 취소 + 재고 복구
//   { action: 'refund', amount, note }        반품·분쟁 환불 (토스 부분 취소)
//   { action: 'reject', note }                반품·분쟁 거절
//   응답: { item, message } — 주문 관리 화면의 한 줄과 같은 모양

export const PATCH = handle(async (request, { params }) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })

  const result = await adminOrderAction(id, body, admin.id)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  audit(admin, { action: `order.${body.action}`, targetType: 'order', targetId: id, after: body, memo: result.message })
  return Response.json(result)
})
