import { NextResponse } from 'next/server'
import { handle } from '@/lib/api/handle.js'
import { db } from '@/lib/db/supabase.js'
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from '@/lib/admin/session.js'

// 관리자 로그아웃입니다. /api/auth/admin/login이 심어준 쿠키 두 개를 지우고, 가능하면
// Supabase Auth 쪽 세션(리프레시 토큰)도 함께 끊습니다. 일반 회원(이메일·구글) 로그인은
// supabase-js가 브라우저에 따로 들고 있는 세션이라 이 라우트가 전혀 건드리지 않습니다.
//
// POST /api/auth/admin/logout → { ok: true, sessionRevoked, cookiesCleared: true }
//
// sessionRevoked는 Supabase 쪽 세션(리프레시 토큰) 무효화가 실제로 됐는지를 따로 알려줍니다
// (쿠키에 토큰이 없었으면 null, 호출은 했지만 실패했으면 false, 성공하면 true). 쿠키 삭제는
// 이 값과 무관하게 — 즉 세션 무효화가 실패하거나 애초에 토큰이 없었어도 — 항상 실행합니다.
// 쿠키 삭제는 Supabase 네트워크 호출에 기대지 않는 로컬 응답 조작이라, "로그아웃을 눌렀는데
// 브라우저에 쿠키만 남는" 상황을 만들지 않기 위함입니다. 그래서 cookiesCleared는 이 라우트가
// 200으로 응답하는 한 항상 true입니다 — 이 핸들러가 쿠키를 설정하기 전에 죽는 경우(handle()이
// 잡아 500을 내려보내는 경우)에만 쿠키가 안 지워진 채로 남을 수 있습니다.
//
// 일반 회원(이메일·구글) 로그인은 supabase-js가 브라우저에 따로 들고 있는 세션이라 이 라우트가
// 전혀 건드리지 않습니다.
//
// sessionRevoked가 true여도 완전한 즉시 무효화는 아닙니다 — auth.admin.signOut()은 리프레시
// 토큰을 끊어서 세션 "연장"은 막지만, 이미 발급된 접근 토큰(JWT)은 그 자체로 유효성을 증명하는
// 구조라 자신의 만료 시각(로그인 시 받은 session.expires_in, 보통 1시간)까지는 서버가 별도로
// 확인하지 않는 한 이론상 유효합니다. 이 라우트가 쿠키를 지우므로 브라우저를 통한 재접근은
// 즉시 막히지만, 토큰 자체가 유출돼 직접 재사용되는 극단적 경우까지는 막지 못합니다 —
// Supabase Auth(및 대부분의 JWT 기반 인증)의 구조적 한계입니다.

export const POST = handle(async (request) => {
  const accessToken = request.cookies.get(ADMIN_ACCESS_COOKIE)?.value

  // null = 애초에 쿠키가 없어 끊을 세션이 없었음. true/false = 실제로 시도한 결과.
  let sessionRevoked = null
  if (accessToken) {
    try {
      const { error } = await db().auth.admin.signOut(accessToken, 'global')
      sessionRevoked = !error
    } catch {
      sessionRevoked = false
    }
  }

  const isProd = process.env.NODE_ENV === 'production'
  // 쿠키를 심을 때와 반드시 같은 path를 써야 제대로 지워집니다(/api/auth/admin/login 참고).
  const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/' }

  const response = NextResponse.json({ ok: true, sessionRevoked, cookiesCleared: true })
  response.cookies.set(ADMIN_ACCESS_COOKIE, '', { ...cookieOptions, maxAge: 0 })
  response.cookies.set(ADMIN_REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 })
  return response
})
