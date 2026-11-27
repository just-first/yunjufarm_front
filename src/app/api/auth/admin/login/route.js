import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { db, must } from '@/lib/db/supabase.js'
import { isValidUsername, isSchemaNotReadyError, LOGIN_FAILED_MESSAGE } from '@/lib/auth/username.js'
import { writeAdminSession } from '@/lib/admin/cookies.js'
import { KEEP_LOGIN_COOKIE } from '@/lib/auth/keepLogin.js'
import { verifiedTotp } from '@/lib/admin/mfa.js'
import { registerAdminSession } from '@/lib/admin/session.js'

// 관리자 전용 아이디(admin_profiles.login_id) + 비밀번호 로그인입니다. 일반 회원 로그인
// (/api/auth/username/login)과는 완전히 분리된 경로이며, 서로 다른 테이블·함수를 씁니다
// (admin_profiles / resolve_admin_login_email — supabase/migrations/0021, 0022 참고).
//
// POST /api/auth/admin/login  { login_id, password, code?, shop? }
//   code: 2단계 인증을 켠 계정만. 없거나 틀리면 401 { error, mfaRequired: true }
// → 성공: { ok: true } + HttpOnly 쿠키(admin_sb_access_token, admin_sb_refresh_token)
//   shop: true(홈페이지 로그인 창)이면 쇼핑몰용 세션 토큰도 함께: { ok: true, session: { access_token, refresh_token } }
// → 실패: { error } — 아이디가 없을 때·비밀번호가 틀렸을 때·관리자 권한이 없을 때
//   전부 같은 메시지와 상태코드를 돌려줘서, 이 아이디가 존재하는지·관리자인지를
//   밖에서 알아낼 수 없게 합니다(계정 열거 방지).
//
// 일반 회원 로그인은 세션 토큰을 JSON으로 내려서 브라우저가 supabase-js에 반영하지만,
// 관리자 세션은 JS가 아예 읽을 수 없는 HttpOnly 쿠키로만 내립니다 — 관리자 계정이
// 뚫렸을 때 피해가 훨씬 크기 때문에, XSS로 토큰이 그대로 탈취되는 경로를 막는 쪽을
// 택했습니다. 쿠키 확인은 src/lib/admin/session.js(getAdminUser)가 합니다.

const limited = createRateLimiter({ limit: 5 })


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
    // 0021/0022 마이그레이션이 아직 적용되지 않아 resolve_admin_login_email()이 없습니다.
    return Response.json({ error: '관리자 로그인은 아직 준비 중이에요.' }, { status: 503 })
  }

  // 일반 회원(관리자 아이디가 없는 계정)은 애초에 email을 못 찾으므로 여기서 걸러집니다.
  if (!email) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  const client = authClient()
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  let { session } = data
  const { user } = data

  // 비밀번호까지 맞았어도 user_roles에 'admin'이 없으면 로그인시키지 않습니다 — admin_profiles
  // 행은 있는데 역할이 나중에 회수된 경우 등, DB 상태가 어긋나 있어도 이 경로로는 절대
  // 들어오지 못하게 하는 마지막 방어선입니다(요구사항: 일반 회원은 관리자 로그인 거부).
  const adminRoles = must(
    await db().from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').limit(1),
  )
  if (adminRoles.length === 0) {
    // 이미 발급된 세션을 그대로 버려두지 않고 즉시 무효화합니다. 실패해도 무시하고
    // 아래와 동일한 401을 내려보냅니다 — 실패 원인을 밖으로 더 드러내지 않기 위함입니다.
    await db().auth.admin.signOut(session.access_token, 'local').catch(() => {})
    return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })
  }

  // 2단계 인증(TOTP). 관리자 설정에서 인증 앱을 등록한 계정만 6자리 코드를 한 번 더 묻습니다.
  // 등록하지 않은 계정(공용 시연 계정 등)은 예전처럼 비밀번호만으로 들어옵니다. (src/lib/admin/mfa.js)
  const factor = verifiedTotp(user)
  if (factor) {
    const code = String(body?.code ?? '').replace(/\s/g, '')
    const reject = async (message) => {
      await db().auth.admin.signOut(session.access_token, 'local').catch(() => {})
      return Response.json({ error: message, mfaRequired: true }, { status: 401 })
    }
    if (body?.shop === true) return reject('2단계 인증을 켠 관리자 계정은 관리자 로그인 화면(/admin/login)에서 들어와 주세요.')
    if (!/^\d{6}$/.test(code)) return reject('인증 앱에 표시된 6자리 코드를 입력해 주세요.')
    const verified = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    if (verified.error || !verified.data?.access_token) return reject('인증 코드가 맞지 않아요. 앱에 표시된 새 코드로 다시 시도해 주세요.')
    session = verified.data // 같은 세션이 aal2로 올라간 새 토큰
  }

  // 이 세션만 DB에서 관리자로 인정받게 기록합니다(0023). 같은 계정의 쇼핑몰 세션은 관리자 권한이 없습니다.
  await registerAdminSession(session.access_token, user.id)

  // 홈페이지 로그인 창에서 아이디로 들어온 경우(shop: true)에는 쇼핑몰용 세션을 하나 더 만들어 돌려줍니다.
  // 위 관리자 세션과 session_id가 다른 별개 세션이라 admin_sessions에 없고, 그래서 관리자 권한이 없습니다.
  // 브라우저는 이 토큰을 supabase.auth.setSession()으로 반영합니다(AuthContext의 login).
  let shopSession = null
  if (body?.shop === true) {
    const shop = await authClient().auth.signInWithPassword({ email, password })
    if (shop.data?.session) {
      shopSession = { access_token: shop.data.session.access_token, refresh_token: shop.data.session.refresh_token }
    }
  }

  // 쿠키는 HttpOnly + 서버 서명(src/lib/admin/cookies.js). 접근 토큰이 만료되면 src/proxy.js가 연장합니다.
  // "로그인 상태 유지" 표시 쿠키는 브라우저가 이 요청 전에 남깁니다(홈페이지 로그인 창). (src/lib/auth/keepLogin.js)
  const keep = request.cookies.get(KEEP_LOGIN_COOKIE)?.value === '1'
  return writeAdminSession(NextResponse.json({ ok: true, ...(shopSession && { session: shopSession }) }), session, keep)
})
