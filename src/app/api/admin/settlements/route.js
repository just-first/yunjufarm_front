import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { generateSettlements, settlementAction } from '@/lib/admin/orders.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 정산 관리
// POST  /api/admin/settlements  { periodEnd: 'YYYY-MM-DD' }
//   그날까지 배송 완료·구매 확정된, 아직 정산 안 된 주문으로 판매자별 정산을 만듭니다. 응답: { created, items }
// PATCH /api/admin/settlements  { ids: [...], action: 'hold' | 'release' | 'pay', reason? }
//   응답: { items } — 바뀐 정산들

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  const result = await generateSettlements(body?.periodEnd)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json(result)
})

export const PATCH = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  const result = await settlementAction(body.ids, body.action, body.reason)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json(result)
})
