import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { cancelTossPayout, payoutBalance, requestTossPayouts, resetTossPayout } from '@/lib/admin/payouts.js'
import { handle } from '@/lib/api/handle.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'

// 관리자 → 정산 관리 → 토스 지급대행. TOSS_PAYOUT_ENABLED=true와 키가 없으면 404 (docs/toss-payment.md 8장)
// GET   /api/admin/payouts                                   지급대행 잔액 { balance: { available, pending } }
// POST  /api/admin/payouts  { ids, scheduleType: 'EXPRESS'|'SCHEDULED', payoutDate? }
//   고른 정산을 토스로 송금 요청(전부 되거나 전부 안 됨). 응답: { items } — 송금 칸이 바뀐 정산들
// PATCH /api/admin/payouts  { id, action: 'cancel' | 'reset' }
//   cancel: 예약 지급(요청됨) 취소, reset: 응답을 못 받아 멈춘 요청을 실패로 정리. 응답: { items }

const off = () => Response.json({ error: '토스 지급대행이 꺼져 있습니다.' }, { status: 404 })
const reply = (result) =>
  result.error
    ? Response.json({ error: result.error, items: result.items }, { status: result.status ?? 400 })
    : Response.json(result)

export const GET = handle(async (request) => {
  if (!payoutEnabled()) return off()
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  return reply(await payoutBalance())
})

export const POST = handle(async (request) => {
  if (!payoutEnabled()) return off()
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  const result = await requestTossPayouts(body.ids, { scheduleType: body.scheduleType, payoutDate: body.payoutDate })
  if (!result.error) audit(admin, { action: 'payout.request', targetType: 'settlement', after: { ids: body.ids, scheduleType: body.scheduleType, payoutDate: body.payoutDate } })
  return reply(result)
})

export const PATCH = handle(async (request) => {
  if (!payoutEnabled()) return off()
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (body?.action === 'cancel' || body?.action === 'reset') {
    const result = await (body.action === 'cancel' ? cancelTossPayout : resetTossPayout)(body.id)
    if (!result.error) audit(admin, { action: `payout.${body.action}`, targetType: 'settlement', targetId: body.id })
    return reply(result)
  }
  return Response.json({ error: 'action은 cancel, reset 중 하나입니다.' }, { status: 400 })
})
