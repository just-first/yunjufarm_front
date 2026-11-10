import { handle } from '@/lib/api/handle.js'
import { ExternalApiError } from '@/lib/external/http.js'
import { collectMarketPrices } from '@/lib/prices/market.js'

// KAMIS 소매 시세를 하루 한 번 모읍니다. Cloudflare는 wrangler.jsonc의 triggers(→ cloudflare-worker.js),
// Vercel은 vercel.json의 crons가 매일 부릅니다.
//
// GET /api/cron/market-prices[?date=2026-11-02]
//   둘 다 Authorization: Bearer <CRON_SECRET> 헤더를 붙여 부릅니다. 같은 값이어야 통과합니다.
//   CRON_SECRET이 없으면 개발 서버에서만 열리고, 배포 환경에서는 막힙니다.
//
// 손으로 돌려 보기(개발 서버): curl http://localhost:3000/api/cron/market-prices

export const maxDuration = 60

function authorized(request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return process.env.NODE_ENV !== 'production'
  return request.headers.get('authorization') === `Bearer ${secret}`
}

export const GET = handle(async (request) => {
  if (!authorized(request)) return Response.json({ error: '권한이 없습니다.' }, { status: 401 })

  const date = new URL(request.url).searchParams.get('date') ?? undefined
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: 'date는 YYYY-MM-DD 형식이어야 합니다.' }, { status: 400 })
  }

  try {
    const result = await collectMarketPrices({ date })
    // 수집 실패는 관리자 예외 알림함에 올라가야 합니다(기획서 7장). 알림 기능이 붙으면 여기서 남기세요.
    if (!result.saved) console.error('[cron/market-prices] 최근 7일 KAMIS 자료가 없습니다', result)
    return Response.json(result, { status: result.saved ? 200 : 502 })
  } catch (error) {
    if (!(error instanceof ExternalApiError)) throw error
    console.error('[cron/market-prices]', error.message)
    return Response.json({ error: error.message }, { status: 502 })
  }
})
