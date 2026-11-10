import 'server-only'
import { createClient } from '@supabase/supabase-js'

// 서버 전용 Supabase 클라이언트입니다. (Route Handler · Server Component에서만)
//
// secret 키(옛 이름 service_role)로 접속해서 RLS를 우회합니다. 아직 로그인이 없어
// "본인 판매자만 자기 상품 쓰기" 같은 RLS 정책을 통과할 사용자가 없기 때문입니다.
// 그래서 권한 검사는 이 키를 쓰는 서버 코드(API 라우트)가 대신 책임집니다.
// 로그인이 붙으면 사용자 세션으로 만든 클라이언트로 바꿔 RLS가 막게 하세요.
//
// SUPABASE_SECRET_KEY에 NEXT_PUBLIC_을 붙이면 브라우저 번들에 들어가 DB 전체가 열립니다.

let client = null

export function db() {
  if (client) return client
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) {
    throw new Error(
      'Supabase 설정이 없습니다. .env.local에 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SECRET_KEY를 넣고 개발 서버를 다시 시작하세요.',
    )
  }
  client = createClient(url, key, {
    // 서버에서 요청마다 쓰는 클라이언트라 로그인 세션을 저장·갱신하지 않습니다.
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}

/**
 * supabase-js는 실패해도 throw하지 않고 { error }를 돌려줍니다.
 * 빠뜨리기 쉬워서 결과를 이 함수에 통과시켜 실패면 throw 합니다.
 *
 *   const rows = must(await db().from('products').select('*'))
 */
export function must({ data, error }) {
  if (error) throw Object.assign(new Error(`Supabase: ${error.message}`), { code: error.code, details: error.details })
  return data
}
