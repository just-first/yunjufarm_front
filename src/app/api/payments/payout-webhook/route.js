import { handlePayoutWebhook } from '@/lib/admin/payouts.js'
import { handle } from '@/lib/api/handle.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'

// 토스페이먼츠 지급대행 웹훅 (payout.changed · seller.changed).
// 개발자센터 → 웹훅에 https://<도메인>/api/payments/payout-webhook 을 등록하고 두 이벤트를 고릅니다.
//
// 서명(tosspayments-webhook-signature)을 보안 키로 확인한 요청만 반영합니다. 서명은 받은 본문 그대로로 계산하므로
// request.json()이 아니라 request.text()로 읽습니다. 토스는 10초 안에 200을 못 받으면 다시 보냅니다.

export const POST = handle(async (request) => {
  if (!payoutEnabled()) return Response.json({ error: '토스 지급대행이 꺼져 있습니다.' }, { status: 404 })
  const raw = await request.text()
  const result = await handlePayoutWebhook(raw, request.headers)
  return Response.json(result.body, { status: result.status })
})
