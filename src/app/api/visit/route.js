import { after } from 'next/server'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { recordVisit } from '@/lib/visits.js'

// 방문 기록: 손님 화면이 바뀔 때마다 src/components/VisitBeacon.jsx가 navigator.sendBeacon으로 부릅니다.
// 기록은 응답(204)을 보낸 뒤에 하고, 실패해도 손님 화면에는 아무 영향이 없습니다. (src/lib/visits.js)
//
// POST /api/visit   body(JSON 글자): { path: '/products/12', ref?: 'https://search.naver.com/...' }

// 한 IP가 1분에 60번 넘게 부르면 기록하지 않습니다. (표를 부풀리는 장난 방지)
const limited = createRateLimiter({ limit: 60, windowMs: 60_000 })
const noContent = () => new Response(null, { status: 204 })

export async function POST(request) {
  if (limited(request)) return noContent()
  let body = null
  try {
    const text = await request.text()
    if (text.length <= 2000) body = JSON.parse(text)
  } catch {
    return noContent()
  }
  if (body && typeof body === 'object') {
    after(() => recordVisit(request, body).catch((error) => console.error('[visit] 방문 기록 실패', error.message)))
  }
  return noContent()
}
