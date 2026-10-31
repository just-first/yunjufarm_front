import 'server-only'

// Route Handler에서 예상 못 한 오류(DB 연결 끊김 등)가 나면 Next.js는 HTML 오류 페이지를 돌려줍니다.
// 화면 코드는 JSON의 error를 읽으므로, 그런 오류도 { error } JSON으로 바꿔 돌려줍니다.
// 내부 메시지에는 키·쿼리 정보가 섞일 수 있어 서버 로그에만 남깁니다.
//
//   export const GET = handle(async (request, ctx) => { ... })

export const handle = (fn) => async (request, ctx) => {
  try {
    return await fn(request, ctx)
  } catch (error) {
    console.error(`[api] ${request.method} ${new URL(request.url).pathname} 실패`, error)
    return Response.json({ error: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}
