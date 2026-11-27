import { after } from 'next/server'
import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { changeSellerStatus, updateSellerCommission } from '@/lib/admin/sellers.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 판매자 관리
// PATCH /api/admin/sellers/:id
//   { action: 'approve' }            입점 승인 — seller 역할·농가가 생기고 생산자 센터가 열립니다
//   { action: 'reject', reason }     입점 반려 (사유는 신청자에게 보여 줄 말)
//   { action: 'suspend', reason }    판매 정지 — 생산자 센터가 막히고 상품이 손님 화면에서 빠집니다
//   { action: 'resume' }             정지 해제
//   { action: 'commission', rate }   판매자별 수수료율(%) 바꾸기 — 다음 정산부터 적용
//   응답: { item } — 판매자 관리 화면의 한 줄과 같은 모양

export const PATCH = handle(async (request, { params }) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })

  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })

  if (body.action === 'commission') {
    const result = await updateSellerCommission(id, body.rate)
    if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
    audit(admin, { action: 'seller.commission', targetType: 'seller', targetId: id, after: { rate: body.rate } })
    return Response.json({ item: result.item })
  }

  const result = await changeSellerStatus(id, body.action, body.reason, admin.id)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  audit(admin, { action: `seller.${body.action}`, targetType: 'seller', targetId: id, after: { action: body.action, reason: body.reason ?? null } })
  // 상추봇이 정지된 판매자의 상품을 안내하지 않게(또는 다시 안내하게) 지식을 새로 읽습니다.
  if (body.action !== 'reject') after(() => refreshKnowledge({ force: true }))
  return Response.json({ item: result.item })
})
