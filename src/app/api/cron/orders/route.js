import { handle } from '@/lib/api/handle.js'
import { cronAuthorized } from '@/lib/api/cron.js'
import { runOrderJobs } from '@/lib/shop/orderJobs.js'
import { pruneOldVisits } from '@/lib/visits.js'

// 주문 자동 처리: 배송 완료 정리 · 결제 대기 만료 · 자동 구매 확정 · 구매 후기 요청 · 판매자 발송 기한 알림 (src/lib/shop/orderJobs.js)
// + 하루 한 번 도는 김에 90일 지난 방문 기록(site_visits)도 지웁니다. (src/lib/visits.js)
// Supabase pg_cron이 하루 한 번 부릅니다. (0035_cron_schedule.sql)
//
// GET /api/cron/orders   Authorization: Bearer <CRON_SECRET>
// 손으로 돌려 보기(개발 서버): curl http://localhost:3000/api/cron/orders

export const maxDuration = 60

export const GET = handle(async (request) => {
  if (!cronAuthorized(request)) return Response.json({ error: '권한이 없습니다.' }, { status: 401 })
  const result = await runOrderJobs()
  result.oldVisits = await pruneOldVisits().catch((error) => ({ error: error.message }))
  return Response.json(result)
})
