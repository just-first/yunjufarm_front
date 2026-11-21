import { timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { STATE_COOKIE, fetchNaverProfile, naverConfigured, naverSignInToken, originOf, safeNext } from '@/lib/auth/naver.js'
import { createSupabaseServerClient } from '@/lib/db/supabaseServer.js'

// 네이버 로그인에서 돌아오는 곳: GET /api/auth/naver/callback?code=…&state=…
// state 확인 → 네이버 프로필 → 우리 계정 찾기·만들기 → 세션 쿠키를 쓰고 원래 화면으로 보냅니다. (src/lib/auth/naver.js)
// 실패하면 홈으로 보내고, 로그인 창이 ?error=naver&error_description=… 안내를 보여 줍니다. (AuthContext)

const limited = createRateLimiter({ limit: 10 })

const sameState = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export async function GET(request) {
  const origin = originOf(request)
  const fail = (message) => {
    const url = new URL('/', origin)
    url.searchParams.set('error', 'naver')
    url.searchParams.set('error_description', message)
    const res = NextResponse.redirect(url)
    res.cookies.delete({ name: STATE_COOKIE, path: '/api/auth/naver' })
    return res
  }

  if (limited(request)) return fail('요청이 너무 잦아요. 잠시 후 다시 시도해주세요.')
  if (!naverConfigured()) return fail('네이버 로그인은 아직 준비 중이에요.')

  const params = new URL(request.url).searchParams
  if (params.get('error')) return fail('네이버 로그인을 취소했어요.')

  const cookieStore = await cookies()
  let saved = null
  try {
    saved = JSON.parse(cookieStore.get(STATE_COOKIE)?.value ?? 'null')
  } catch {
    saved = null
  }
  const code = params.get('code')
  const state = params.get('state')
  if (!code || !saved || !sameState(saved.state, state)) return fail('로그인 시간이 지났어요. 다시 시도해주세요.')

  try {
    const profile = await fetchNaverProfile(code, state)
    const { tokenHash } = await naverSignInToken(profile)
    // 서버 클라이언트가 세션 쿠키를 씁니다("로그인 상태 유지" 표시 쿠키 yj_keep도 그대로 반영).
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash })
    if (error) {
      console.error('[naver] 세션 만들기 실패', error.message)
      return fail('네이버 로그인에 실패했어요. 잠시 후 다시 시도해주세요.')
    }
  } catch (error) {
    return fail(error.message)
  }

  const res = NextResponse.redirect(new URL(safeNext(saved.next), origin))
  res.cookies.delete({ name: STATE_COOKIE, path: '/api/auth/naver' })
  return res
}
