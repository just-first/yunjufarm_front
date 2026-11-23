import { requireAdmin } from '@/lib/admin/apiGuard.js'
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
  const denied = await requireAdmin(request)
  if (denied) return denied
  return reply(await payoutBalance())
})

export const POST = handle(async (request) => {
  if (!payoutEnabled()) return off()
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  return reply(await requestTossPayouts(body.ids, { scheduleType: body.scheduleType, payoutDate: body.payoutDate }))
})

export const PATCH = handle(async (request) => {
  if (!payoutEnabled()) return off()
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  if (body?.action === 'cancel') return reply(await cancelTossPayout(body.id))
  if (body?.action === 'reset') return reply(await resetTossPayout(body.id))
  return Response.json({ error: 'action은 cancel, reset 중 하나입니다.' }, { status: 400 })
})
