import { NextResponse } from 'next/server'
import { SESSION_COOKIE, decodeSession } from '@/lib/admin/session.js'

// 로그인 쿠키가 없는 사람을 관리자 화면 밖으로 먼저 돌려보내는 1차 확인입니다.
// 실제 권한 확인은 각 화면과 기능에서 requireAdmin()으로 다시 합니다.
export default function proxy(req) {
  const { pathname, search } = req.nextUrl
  if (pathname === '/admin/login') return NextResponse.next()

  const session = decodeSession(req.cookies.get(SESSION_COOKIE)?.value)
  if (!session) {
    const url = new URL('/admin/login', req.nextUrl)
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
}
