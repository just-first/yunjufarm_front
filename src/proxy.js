import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, adminSessionCookies, unsealAdminCookie } from '@/lib/admin/cookies.js'
import { KEEP_LOGIN_COOKIE, applyKeepLogin } from '@/lib/auth/keepLogin.js'

// 매 요청마다 로그인 세션 두 가지를 연장합니다. Next.js 16부터 middleware.js는 proxy.js로 이름이 바뀌었을 뿐 동작은 같습니다.
//
// 1. 일반 회원(구매자·판매자 공통) Supabase 세션 쿠키 — auth.getClaims()로 만료 직전 토큰을 갱신해 다시 씁니다.
// 2. 관리자 세션(HttpOnly 쿠키, src/lib/admin/cookies.js) — 접근 쿠키가 만료로 사라졌고 서명된 refresh 쿠키가
//    남아 있으면 새 세션을 받아 다시 심습니다. 이게 없으면 관리자는 1시간마다 다시 로그인해야 합니다.
//
// "이 사용자가 seller·admin인지" 같은 DB 조회는 여기서 하지 않습니다 — Next.js 공식 가이드가 Proxy를 인가 수단으로
// 쓰지 말라고 권고합니다(모든 요청·프리페치마다 돕니다). 권한 검사는 src/lib/auth/serverSession.js·
// src/lib/admin/session.js가 각 레이아웃·라우트 안에서 합니다.

function authKeys() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  return url && key ? { url, key } : null
}

// "로그인 상태 유지"를 체크하지 않았으면 다시 심는 로그인 쿠키에서 만료일을 뺍니다. (src/lib/auth/keepLogin.js)
const keepLogin = (request) => request.cookies.get(KEEP_LOGIN_COOKIE)?.value === '1'

/** 관리자 세션을 연장해야 하면 심을 쿠키 목록, 아니면 null */
async function refreshAdminSession(request, { url, key }) {
  if (request.cookies.has(ADMIN_ACCESS_COOKIE)) return null
  const raw = request.cookies.get(ADMIN_REFRESH_COOKIE)?.value
  if (!raw) return null

  const refreshToken = unsealAdminCookie(raw)
  if (!refreshToken) return adminSessionCookies(null) // 서명이 안 맞는 쿠키는 지웁니다.

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken })
  // 만료·로그아웃된 refresh 토큰이면 쿠키를 지워 다음 요청부터 다시 묻지 않게 합니다. (/admin은 로그인 화면으로 갑니다)
  return adminSessionCookies(error || !data.session ? null : data.session, keepLogin(request))
}

export async function proxy(request) {
  const keys = authKeys()
  if (!keys) return NextResponse.next({ request }) // 설정이 없으면 세션 갱신만 건너뛰고 요청은 그대로 통과시킵니다.

  // 새 관리자 쿠키는 이번 요청의 레이아웃·라우트도 바로 읽도록 요청 쪽에도 넣고, 브라우저에는 응답으로 심습니다.
  const adminCookies = await refreshAdminSession(request, keys).catch(() => null)
  for (const [name, value] of adminCookies ?? []) {
    if (value) request.cookies.set(name, value)
    else request.cookies.delete(name)
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(keys.url, keys.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        const keep = keepLogin(request)
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, applyKeepLogin(options, keep, value)))
      },
    },
  })

  // DB는 조회하지 않습니다 — 토큰 유효성 확인·필요시 갱신만 합니다.
  // getUser()는 매 요청 Supabase Auth 서버에 왕복하지만, getClaims()는 공개키(JWKS, 한 번 받아 캐시)로
  // 서명을 서버 안에서 검증합니다. 만료된 토큰은 내부에서 refresh 후 setAll로 쿠키를 다시 씁니다.
  // 우리 프로젝트는 비대칭 키(ES256)를 써서 이 경로를 탑니다 — HS256으로 되돌리면 getUser()와 같은 왕복이 생깁니다.
  // 탈퇴·강제 로그아웃 즉시 반영이 필요한 권한 검사는 serverSession.js의 getUser()가 그대로 맡습니다.
  await supabase.auth.getClaims()

  for (const [name, value, options] of adminCookies ?? []) response.cookies.set(name, value, options)
  return response
}

export const config = {
  matcher: [
    // 정적 자산은 제외합니다.
    '/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
