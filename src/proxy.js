import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'

// 일반 회원(구매자·판매자 공통) Supabase 세션 쿠키를 매 요청마다 갱신합니다. Next.js 16부터
// middleware.js는 proxy.js로 이름이 바뀌었을 뿐 동작은 같습니다(파일·함수 이름만 변경).
//
// 여기서 하는 일은 딱 하나, auth.getUser()를 불러 만료 직전 토큰을 갱신하고 그 결과를
// 쿠키에 다시 써주는 것뿐입니다. "이 사용자가 seller인지" 같은 DB 조회는 절대 여기서
// 하지 않습니다 — Next.js 공식 가이드가 Proxy를 완전한 인가 수단으로 쓰지 말라고 권고하고
// (모든 요청·프리페치마다 돌기 때문에 DB 조회를 넣으면 성능 문제가 생김), 실제 권한
// 검사는 src/lib/auth/serverSession.js의 getSellerUser()가 각 레이아웃·라우트 안에서 합니다.
//
// 관리자 전용 쿠키(admin_sb_access_token · admin_sb_refresh_token, src/lib/admin/session.js)는
// 이름이 완전히 달라 이 코드가 건드릴 수 없고, matcher에서도 /admin과 /api/auth/admin을
// 아예 제외해 관리자 로그인 흐름과는 실행 경로 자체가 겹치지 않습니다.

export async function proxy(request) {
  let response = NextResponse.next({ request })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response // 설정이 없으면 세션 갱신만 건너뛰고 요청은 그대로 통과시킵니다.

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  // DB는 조회하지 않습니다 — 토큰 유효성 확인·필요시 갱신만 합니다.
  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    // 정적 자산과 관리자 영역(별도 쿠키·별도 로그인)은 제외합니다.
    '/((?!_next/static|_next/image|favicon\\.ico|admin|api/auth/admin|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
