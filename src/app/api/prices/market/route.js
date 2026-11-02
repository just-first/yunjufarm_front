import { MARKET_ITEMS } from '@/data/marketItems.js'
import { handle } from '@/lib/api/handle.js'
import { getLatestMarketPrices } from '@/lib/prices/market.js'

// 원물별 최근 소매 시세 (KAMIS, 하루 1회 수집한 값). 메인 "시세 안내"·상품 상세 "가격 비교" 탭이 씁니다.
//
// GET /api/prices/market            전체
// GET /api/prices/market?items=배,사과
// → { prices: [{ produce, price, unit, grade, date, source, previous }] }
//
// 화면에는 반드시 기준일(date)·출처(source)·단위(unit)를 함께 표시하세요.
// 서버 컴포넌트에서는 이 라우트 대신 getLatestMarketPrices()를 바로 불러도 됩니다.

const KNOWN = new Set(MARKET_ITEMS.map((m) => m.produce))

export const GET = handle(async (request) => {
  const asked = new URL(request.url).searchParams.get('items')
  const items = asked ? asked.split(',').map((s) => s.trim()).filter((s) => KNOWN.has(s)) : undefined
  if (asked && !items.length) return Response.json({ prices: [] })

  const prices = await getLatestMarketPrices(items)
  // 하루 한 번 바뀌는 값이라 CDN에 10분 둡니다.
  return Response.json({ prices }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } })
})
