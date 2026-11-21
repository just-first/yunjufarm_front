import { createClient } from '@supabase/supabase-js'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { checkWithdrawable, withdrawAccount } from '@/lib/account/withdraw.js'
import { db } from '@/lib/db/supabase.js'

// 회원 탈퇴 (마이페이지 → 계정 관리)
//
// GET  /api/account/withdraw                          → { ok: true } 또는 { error } (탈퇴할 수 있는지 미리 확인)
// POST /api/account/withdraw  { confirm, password? }  → { ok: true, mode }
//   confirm: '탈퇴합니다'를 그대로 입력해야 합니다.
//   비밀번호가 있는 계정(이메일 가입)은 현재 비밀번호도 확인합니다. Google·네이버로만 가입한 계정은 비밀번호가 없습니다.
// 처리 방식은 src/lib/account/withdraw.js 참고. 끝나면 화면이 로그아웃합니다.

const CONFIRM_TEXT = '탈퇴합니다'
const limited = createRateLimiter({ limit: 5 })

const hasPassword = (user) => (user.app_metadata?.providers ?? [user.app_metadata?.provider]).includes('email')

async function passwordMatches(email, password) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) return false
  await db().auth.admin.signOut(data.session.access_token, 'local').catch(() => {})
  return true
}

const reply = (result) =>
  result.error ? Response.json({ error: result.error }, { status: result.status ?? 400 }) : Response.json({ ok: true, ...result })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const result = await checkWithdrawable(user.id)
  return result.error ? reply(result) : Response.json({ ok: true })
})

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '요청이 너무 잦아요. 잠시 후 다시 시도해주세요.' }, { status: 429 })

  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (String(body?.confirm ?? '').trim() !== CONFIRM_TEXT) {
    return Response.json({ error: `확인 칸에 '${CONFIRM_TEXT}'를 그대로 입력해주세요.` }, { status: 400 })
  }
  if (hasPassword(user)) {
    const password = String(body?.password ?? '')
    if (!password) return Response.json({ error: '현재 비밀번호를 입력해주세요.' }, { status: 400 })
    if (!(await passwordMatches(user.email, password))) return Response.json({ error: '비밀번호가 일치하지 않아요.' }, { status: 400 })
  }

  return reply(await withdrawAccount(user.id))
})
