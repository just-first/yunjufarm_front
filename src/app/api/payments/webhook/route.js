import { handle } from '@/lib/api/handle.js'
import { syncPaymentFromWebhook } from '@/lib/shop/orders.js'

// 토스페이먼츠 웹훅. 개발자센터 → 웹훅에 https://<도메인>/api/payments/webhook 을 등록합니다.
// (결제 상태 변경 PAYMENT_STATUS_CHANGED, 가상계좌 입금 DEPOSIT_CALLBACK)
//
// 본문은 누구나 보낼 수 있으므로 믿지 않습니다. 주문번호로 저장된 결제를 찾아 토스 API로 다시 조회한 결과만 반영합니다.
// 토스는 200이 아니면 다시 보내므로, 모르는 주문이어도 200으로 답합니다.

export const POST = handle(async (request) => {
  const body = await request.json().catch(() => null)
  const result = await syncPaymentFromWebhook(body)
  return Response.json(result)
})
