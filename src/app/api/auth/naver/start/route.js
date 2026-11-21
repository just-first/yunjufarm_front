import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { STATE_COOKIE, authorizeUrl, naverConfigured, originOf, safeNext } from '@/lib/auth/naver.js'

// 네이버 로그인 시작: GET /api/auth/naver/start?next=/mypage
// 위조 요청을 막는 state 값과 돌아갈 경로를 쿠키(10분)에 남기고 네이버 로그인 화면으로 보냅니다. (src/lib/auth/naver.js)
export async function GET(request) {
  const back = new URL('/', originOf(request))
  if (!naverConfigured()) {
    back.searchParams.set('error', 'naver')
    back.searchParams.set('error_description', '네이버 로그인은 아직 준비 중이에요.')
    return NextResponse.redirect(back)
  }
  const state = randomBytes(16).toString('hex')
  const next = safeNext(new URL(request.url).searchParams.get('next'))
  const res = NextResponse.redirect(authorizeUrl(request, state))
  res.cookies.set(STATE_COOKIE, JSON.stringify({ state, next }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth/naver',
    maxAge: 600,
  })
  return res
}
