import { createClient } from '@supabase/supabase-js'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { db } from '@/lib/db/supabase.js'

// 로그인한 회원의 비밀번호 변경입니다(마이페이지 → 계정 관리).
//
// POST /api/auth/password  { current, next }
// → 성공: { ok: true }   실패: { error }
//
// 브라우저에서 supabase.auth.updateUser({ password })만 부르면 현재 비밀번호를 묻지 않아서, 로그인된 채로
// 자리를 비운 사이 누가 비밀번호를 바꿔 계정을 가져갈 수 있습니다. 그래서 서버에서 현재 비밀번호를 먼저
// 확인합니다. 확인용으로 만든 세션은 바로 끊습니다.
// 비밀번호를 바꾸면 Supabase가 이 계정의 모든 세션을 끊습니다(지금 브라우저·다른 기기·관리자 세션 모두).
// 지금 브라우저는 AuthContext의 changePassword가 새 비밀번호로 다시 로그인해 둡니다.
// 잊어버린 비밀번호는 로그인 창 → 비밀번호 찾기(메일 링크 → /auth/reset-password)로 바꿉니다.

const limited = createRateLimiter({ limit: 5 })
const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

function authClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '요청이 너무 잦아요. 잠시 후 다시 시도해주세요.' }, { status: 429 })

  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const current = String(body?.current ?? '')
  const next = String(body?.next ?? '')
  if (!current) return Response.json({ error: '현재 비밀번호를 입력해주세요.' }, { status: 400 })
  if (!PASSWORD_RULE.test(next)) return Response.json({ error: '새 비밀번호는 영문과 숫자를 섞어 8자 이상 입력해주세요.' }, { status: 400 })
  if (next === current) return Response.json({ error: '현재와 다른 비밀번호를 입력해주세요.' }, { status: 400 })

  const { data, error } = await authClient().auth.signInWithPassword({ email: user.email, password: current })
  if (error || !data.session) return Response.json({ error: '현재 비밀번호가 일치하지 않아요.' }, { status: 400 })
  await db().auth.admin.signOut(data.session.access_token, 'local').catch(() => {})

  const { error: failed } = await db().auth.admin.updateUserById(user.id, { password: next })
  if (failed) {
    console.error('[auth/password] 비밀번호 변경 실패:', failed.message)
    return Response.json({ error: '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해주세요.' }, { status: 500 })
  }
  return Response.json({ ok: true })
})
