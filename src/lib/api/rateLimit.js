// IP별 요청 횟수 제한. 로그인 없이 부를 수 있는 라우트가 외부 API 호출량(키 한도)을 태우지 않게 막습니다.
//
// 메모리에 두므로 서버를 재시작하면 초기화되고, 서버가 여러 대면 대마다 따로 셉니다.
// (/api/ai의 상추봇 제한과 같은 방식. 배포가 여러 인스턴스면 공용 저장소로 옮기세요)
//
//   const limited = createRateLimiter({ limit: 10, windowMs: 60_000 })
//   if (limited(request)) return Response.json({ error: '...' }, { status: 429 })

export function createRateLimiter({ limit, windowMs = 60_000 }) {
  const hits = new Map()

  return function limited(request) {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
    const now = Date.now()
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs)
    recent.push(now)
    hits.set(ip, recent)
    // 오래된 IP가 쌓여 메모리가 늘지 않게 가끔 비웁니다.
    if (hits.size > 5000) {
      for (const [key, times] of hits) if (now - times.at(-1) > windowMs) hits.delete(key)
    }
    return recent.length > limit
  }
}
