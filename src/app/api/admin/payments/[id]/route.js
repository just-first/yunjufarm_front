import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { handle } from '@/lib/api/handle.js'
import { TossError } from '@/lib/payments/toss.js'
import { resyncPayment } from '@/lib/shop/orders.js'

// 관리자 → 결제·수익 관리
// POST /api/admin/payments/:id   토스에서 결제 상태를 다시 읽어 DB(결제·주문 상태)에 반영합니다.
//   상점관리자에서 직접 취소·환불했거나 웹훅을 놓쳤을 때 씁니다.

export const POST = handle(async (request, { params }) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: '결제를 찾을 수 없습니다.' }, { status: 404 })
  try {
    const result = await resyncPayment(id)
    if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  } catch (err) {
    if (err instanceof TossError) return Response.json({ error: `토스 조회 실패: ${err.message}` }, { status: 400 })
    throw err
  }
  audit(admin, { action: 'payment.resync', targetType: 'payment', targetId: id })
  return Response.json({ ok: true })
})
