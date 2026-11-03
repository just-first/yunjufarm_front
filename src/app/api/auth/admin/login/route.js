import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { db, must } from '@/lib/db/supabase.js'
import { isValidUsername, isSchemaNotReadyError, LOGIN_FAILED_MESSAGE } from '@/lib/auth/username.js'
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from '@/lib/admin/session.js'

// 관리자 전용 아이디(admin_profiles.login_id) + 비밀번호 로그인입니다. 일반 회원 로그인
// (/api/auth/username/login)과는 완전히 분리된 경로이며, 서로 다른 테이블·함수를 씁니다
// (admin_profiles / resolve_admin_login_email — supabase/migrations/0016, 0017 참고).
//
// POST /api/auth/admin/login  { login_id, password }
// → 성공: { ok: true } + HttpOnly 쿠키(admin_sb_access_token, admin_sb_refresh_token)
// → 실패: { error } — 아이디가 없을 때·비밀번호가 틀렸을 때·관리자 권한이 없을 때
//   전부 같은 메시지와 상태코드를 돌려줘서, 이 아이디가 존재하는지·관리자인지를
//   밖에서 알아낼 수 없게 합니다(계정 열거 방지).
//
// 일반 회원 로그인은 세션 토큰을 JSON으로 내려서 브라우저가 supabase-js에 반영하지만,
// 관리자 세션은 JS가 아예 읽을 수 없는 HttpOnly 쿠키로만 내립니다 — 관리자 계정이
// 뚫렸을 때 피해가 훨씬 크기 때문에, XSS로 토큰이 그대로 탈취되는 경로를 막는 쪽을
// 택했습니다. /admin 화면·관리자 API의 접근 제한(이 쿠키를 읽어 세션을 확인하는 부분)은
// 다음 단계에서 구현합니다 — 이번 라우트는 로그인해서 쿠키를 심는 것까지만 합니다.

const limited = createRateLimiter({ limit: 5 })

// 쿠키 이름은 src/lib/admin/session.js 한 곳(ADMIN_ACCESS_COOKIE·ADMIN_REFRESH_COOKIE)에서만
// 정의해 login·logout 라우트가 어긋나지 않게 합니다.
// Supabase 프로젝트의 Refresh Token 만료 설정(대시보드 Authentication → Sessions)과
// 다르면 맞춰서 조정하세요. 이 값은 쿠키를 브라우저가 언제 지우는지만 정할 뿐,
// 실제 토큰 유효기간은 Supabase가 별도로 관리합니다.
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30일

// signInWithPassword만 쓰는 일회용 서버 클라이언트입니다. 세션을 저장하지 않고,
// publishable key만 사용합니다(secret key는 "아이디 → 이메일" 조회·관리자 역할
// 확인에만 씁니다 — /api/auth/username/login과 같은 분리 원칙).
function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new Error(
      'Supabase 설정이 없습니다. .env.local에 NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 넣고 개발 서버를 다시 시작하세요.',
    )
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '로그인 시도가 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const loginId = String(body?.login_id ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  if (!isValidUsername(loginId) || !password) {
    return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 400 })
  }

  let email
  try {
    email = must(await db().rpc('resolve_admin_login_email', { p_identifier: loginId }))
  } catch (error) {
    if (!isSchemaNotReadyError(error)) throw error
    // 0016/0017 마이그레이션이 아직 적용되지 않아 resolve_admin_login_email()이 없습니다.
    return Response.json({ error: '관리자 로그인은 아직 준비 중이에요.' }, { status: 503 })
  }

  // 일반 회원(관리자 아이디가 없는 계정)은 애초에 email을 못 찾으므로 여기서 걸러집니다.
  if (!email) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  const { data, error } = await authClient().auth.signInWithPassword({ email, password })
  if (error || !data.session) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  const { session, user } = data

  // 비밀번호까지 맞았어도 user_roles에 'admin'이 없으면 로그인시키지 않습니다 — admin_profiles
  // 행은 있는데 역할이 나중에 회수된 경우 등, DB 상태가 어긋나 있어도 이 경로로는 절대
  // 들어오지 못하게 하는 마지막 방어선입니다(요구사항: 일반 회원은 관리자 로그인 거부).
  const adminRoles = must(
    await db().from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').limit(1),
  )
  if (adminRoles.length === 0) {
    // 이미 발급된 세션을 그대로 버려두지 않고 즉시 무효화합니다. 실패해도 무시하고
    // 아래와 동일한 401을 내려보냅니다 — 실패 원인을 밖으로 더 드러내지 않기 위함입니다.
    await db().auth.admin.signOut(session.access_token, 'global').catch(() => {})
    return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })
  }

  const isProd = process.env.NODE_ENV === 'production'
  // path: '/' — /admin 화면과(다음 단계에서 만들) /api/admin/* 라우트 양쪽에 다 실려야 하므로
  // 관리자 패널 하위로 좁히지 않습니다. sameSite: 'strict' — 관리자 로그인은 같은 사이트
  // 안에서만 호출되고(OAuth 리디렉션처럼 타 사이트를 거쳐 돌아오는 흐름이 없음) 가장 엄격한
  // 값을 써도 깨지지 않습니다.
  const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/' }

  const response = NextResponse.json({ ok: true })
  response.cookies.set(ADMIN_ACCESS_COOKIE, session.access_token, { ...cookieOptions, maxAge: session.expires_in })
  response.cookies.set(ADMIN_REFRESH_COOKIE, session.refresh_token, { ...cookieOptions, maxAge: REFRESH_COOKIE_MAX_AGE })
  return response
})
