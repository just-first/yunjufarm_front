import { createHmac, timingSafeEqual } from 'node:crypto'

// 관리자 세션 쿠키(HttpOnly)를 심고·읽고·지우는 곳입니다. login·logout 라우트와 src/proxy.js(세션 연장)가
// 함께 씁니다. proxy에서도 불러야 해서 'server-only'를 넣지 않았습니다 — 브라우저 코드에서 import하지 마세요.
//
// 쿠키 값은 "토큰.서명"입니다. 서명은 SUPABASE_SECRET_KEY로 만든 HMAC이라 서버만 만들 수 있습니다.
// 관리자도 쇼핑몰에는 일반 로그인(브라우저가 JS로 읽을 수 있는 쿠키)으로 들어오는데, 그 토큰이 새어도
// 관리자 쿠키에 그대로 넣어서는 통과하지 못하게 하려는 것입니다 — 관리자 권한은 /admin/login에서 받은
// 세션으로만 씁니다.

export const ADMIN_ACCESS_COOKIE = 'admin_sb_access_token'
export const ADMIN_REFRESH_COOKIE = 'admin_sb_refresh_token'

// 브라우저가 refresh 쿠키를 언제 지우는지만 정합니다. 실제 유효기간은 Supabase(Authentication → Sessions) 설정입니다.
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30일

// path '/': /admin 화면과 관리자 API(/api/admin/*, /api/ai/faq 등) 양쪽에 실려야 합니다.
// sameSite 'strict': 관리자 화면은 다른 사이트를 거쳐 돌아오는 흐름이 없습니다.
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' })

function sign(token) {
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error('SUPABASE_SECRET_KEY가 없어 관리자 세션을 확인할 수 없습니다. .env.local을 확인하세요.')
  return createHmac('sha256', key).update(token).digest('base64url')
}

const seal = (token) => `${token}.${sign(token)}`

/** 쿠키 값 → 토큰. 서명이 없거나 맞지 않으면 null */
export function unsealAdminCookie(value) {
  if (!value) return null
  const at = value.lastIndexOf('.')
  if (at <= 0) return null
  const token = value.slice(0, at)
  const given = Buffer.from(value.slice(at + 1))
  const expected = Buffer.from(sign(token))
  return given.length === expected.length && timingSafeEqual(given, expected) ? token : null
}

/**
 * 로그인·연장 때 심을 쿠키 목록 [이름, 값, 옵션]. 접근 쿠키는 토큰 만료(보통 1시간)와 함께 사라지고,
 * 그 뒤 첫 요청에서 src/proxy.js가 refresh 쿠키로 새 세션을 받아 다시 심습니다.
 * @param {{access_token: string, refresh_token: string, expires_in: number} | null} session null이면 지우기
 * @param {boolean} keep "로그인 상태 유지"(src/lib/auth/keepLogin.js). false면 refresh 쿠키를 세션 쿠키로 심어
 *   브라우저를 닫을 때 사라지게 합니다. 접근 쿠키는 위 연장 구조 때문에 짧은 만료(1시간 이내)를 그대로 둡니다.
 */
export function adminSessionCookies(session, keep = true) {
  const options = cookieOptions()
  if (!session) {
    return [
      [ADMIN_ACCESS_COOKIE, '', { ...options, maxAge: 0 }],
      [ADMIN_REFRESH_COOKIE, '', { ...options, maxAge: 0 }],
    ]
  }
  return [
    // 토큰보다 1분 먼저 지워, 만료 직전 토큰이 쿠키에 남아 요청 도중 거절되는 일을 막습니다.
    [ADMIN_ACCESS_COOKIE, seal(session.access_token), { ...options, maxAge: Math.max(60, session.expires_in - 60) }],
    [ADMIN_REFRESH_COOKIE, seal(session.refresh_token), keep ? { ...options, maxAge: REFRESH_COOKIE_MAX_AGE } : options],
  ]
}

/** NextResponse에 관리자 쿠키를 심거나(session) 지웁니다(null). */
export function writeAdminSession(response, session, keep = true) {
  for (const [name, value, options] of adminSessionCookies(session, keep)) response.cookies.set(name, value, options)
  return response
}
