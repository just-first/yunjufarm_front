import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { KEEP_LOGIN_COOKIE, applyKeepLogin } from '@/lib/auth/keepLogin.js'

// Server Component · Route Handler에서 "요청을 보낸 사람이 누구인지" 확인할 때 쓰는
// 클라이언트입니다. publishable key만 쓰고, 그 사람이 보낸 쿠키(next/headers의 cookies())
// 로만 인증합니다 — secret/service_role 키로 사용자를 인증하지 않습니다(그 키는 RLS를
// 우회하므로 "누구인지 확인"이 아니라 "서버가 대신 조회"할 때만 src/lib/db/supabase.js를
// 따로 씁니다). 관리자 로그인(admin_sb_* 쿠키, src/lib/admin/session.js)과는 완전히
// 별개의 쿠키·클라이언트입니다.
//
// Server Component 안에서는 쿠키를 쓸 수 없어 setAll이 실패할 수 있습니다 — 이건 정상이며,
// src/proxy.js가 매 요청마다 세션 쿠키를 갱신해주므로 여기서는 조용히 무시해도 안전합니다
// (@supabase/ssr 공식 패턴).

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new Error(
      'Supabase 설정이 없습니다. .env.local에 NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 넣고 개발 서버를 다시 시작하세요.',
    )
  }

  const cookieStore = await cookies()

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          // "로그인 상태 유지"를 체크하지 않았으면 만료일을 빼서 세션 쿠키로 씁니다. (src/lib/auth/keepLogin.js)
          const keep = cookieStore.get(KEEP_LOGIN_COOKIE)?.value === '1'
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, applyKeepLogin(options, keep, value)))
        } catch {
          // Server Component에서의 호출 — 위 주석 참고, 무시해도 안전합니다.
        }
      },
    },
  })
}
