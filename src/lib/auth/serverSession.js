import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { createSupabaseServerClient } from '@/lib/db/supabaseServer.js'

// 구매자·판매자 공통 로그인 세션을 서버에서 확인합니다 — src/lib/admin/session.js의
// getAdminUser()와 같은 원칙입니다: 실패 이유(토큰 없음·만료·권한 없음)를 구분하지 않고
// 항상 null만 돌려줘서, 호출하는 쪽이 "중간 상태"를 사용자에게 다르게 보여주지 않게 합니다.
//
// getUser()는 쿠키의 토큰을 Supabase Auth 서버에 매번 직접 확인합니다(로컬에서 JWT만
// 디코드하는 getSession()과 달리 위조·만료된 토큰이 그대로 통과하지 않습니다).

export async function getServerUser() {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return data.user
}

export async function getSellerUser() {
  const user = await getServerUser()
  if (!user) return null

  try {
    const roles = must(
      await db().from('user_roles').select('role').eq('user_id', user.id).eq('role', 'seller').limit(1),
    )
    if (roles.length === 0) return null
  } catch {
    return null
  }

  return user
}
