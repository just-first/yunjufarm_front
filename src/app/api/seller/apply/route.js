import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { submitSellerApplication } from '@/lib/catalog/sellerApply.js'

// 입점 신청 (로그인한 구매자)
// POST /api/seller/apply  { shopName, ceo, bizNumber, bizOpenDate, mailOrderNumber?, address, contactPhone, contactEmail? }
//   응답: { application: { status: 'pending', reason, appliedAt, form } }
// 국세청 진위확인을 통과해야 접수됩니다(확인 서비스가 안 되면 확인 없이 접수하고 관리자가 봅니다).

// 국세청 호출 한도 보호
const limited = createRateLimiter({ limit: 5 })

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인 후 신청할 수 있어요.' }, { status: 401 })
  if (limited(request)) return Response.json({ error: '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const result = await submitSellerApplication(user.id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ application: result.application })
})
