import { createClient } from '@supabase/supabase-js'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { db, must } from '@/lib/db/supabase.js'
import { isValidUsername, isSchemaNotReadyError, LOGIN_FAILED_MESSAGE } from '@/lib/auth/username.js'

// 아이디(username)로 로그인합니다. 이메일 로그인은 브라우저에서 바로 Supabase Auth를 부르지만,
// 아이디는 "아이디 → 이메일" 변환이 필요해서 서버에서만 처리합니다 — 변환된 이메일은 응답에
// 절대 포함하지 않고, 성공하면 세션 토큰만 돌려줍니다.
//
// POST /api/auth/username/login  { username, password }
// → 성공: { session }  (브라우저가 supabase.auth.setSession(session)으로 로그인 상태를 반영)
// → 실패: { error } — 아이디가 없을 때도 비밀번호가 틀렸을 때도 같은 메시지를 돌려줘서
//   "이 아이디가 있는지"를 밖에서 알아낼 수 없게 합니다(계정 열거 방지). 관리자 계정은
//   resolve_login_email()이 애초에 찾아주지 않으므로 이 경로로는 로그인할 수 없습니다.

const limited = createRateLimiter({ limit: 8 })

// signInWithPassword만 쓰는 일회용 서버 클라이언트입니다. 세션을 저장하지 않고,
// publishable key만 사용합니다(secret key는 "아이디 → 이메일" 조회에만 씁니다).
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
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  if (!isValidUsername(username) || !password) {
    return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 400 })
  }

  let email
  try {
    email = must(await db().rpc('resolve_login_email', { p_identifier: username }))
  } catch (error) {
    if (!isSchemaNotReadyError(error)) throw error
    // 0021 마이그레이션이 아직 적용되지 않아 resolve_login_email() 함수가 없습니다.
    return Response.json({ error: '아이디 로그인은 아직 준비 중이에요. 이메일로 로그인해 주세요.' }, { status: 503 })
  }

  if (!email) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  const { data, error } = await authClient().auth.signInWithPassword({ email, password })
  if (error || !data.session) return Response.json({ error: LOGIN_FAILED_MESSAGE }, { status: 401 })

  return Response.json({ session: data.session })
})
