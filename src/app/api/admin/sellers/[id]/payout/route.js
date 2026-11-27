import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { refreshTossSeller, registerTossSeller, tossSellerDraft } from '@/lib/admin/payouts.js'
import { handle } from '@/lib/api/handle.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'

// 관리자 → 판매자 관리 → 토스 지급대행 셀러. 지급대행이 꺼져 있으면 404
// GET  /api/admin/sellers/:id/payout                                    등록 상태와 등록에 쓸 입점 정보 { item }
// POST /api/admin/sellers/:id/payout  { action: 'register', businessType, bankCode }  토스 셀러 등록
// POST /api/admin/sellers/:id/payout  { action: 'refresh' }                           토스에서 셀러 상태 다시 읽기
//   응답: { item: { tossSellerId, payoutStatus, payoutRegisteredAt } }

const off = () => Response.json({ error: '토스 지급대행이 꺼져 있습니다.' }, { status: 404 })
const reply = (result) =>
  result.error ? Response.json({ error: result.error }, { status: result.status ?? 400 }) : Response.json({ item: result.item })

export const GET = handle(async (request, { params }) => {
  if (!payoutEnabled()) return off()
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const { id } = await params
  return reply(await tossSellerDraft(id))
})

export const POST = handle(async (request, { params }) => {
  if (!payoutEnabled()) return off()
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  if (body?.action === 'register') {
    const result = await registerTossSeller(id, { businessType: body.businessType, bankCode: body.bankCode })
    if (!result.error) audit(admin, { action: 'payout.registerSeller', targetType: 'seller', targetId: id, after: { businessType: body.businessType } })
    return reply(result)
  }
  if (body?.action === 'refresh') return reply(await refreshTossSeller(id))
  return Response.json({ error: 'action은 register, refresh 중 하나입니다.' }, { status: 400 })
})
