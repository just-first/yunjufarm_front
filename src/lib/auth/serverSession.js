import 'server-only'
import { redirect } from 'next/navigation'
import { db, must } from '@/lib/db/supabase.js'
import { createSupabaseServerClient } from '@/lib/db/supabaseServer.js'
import { mfaSatisfied, verifiedTotp } from '@/lib/auth/mfa.js'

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

  // 2단계 인증을 켠 계정은 코드까지 확인한 세션(aal2)이어야 로그인한 것으로 봅니다.
  // getUser()가 방금 서버에서 확인한 토큰과 같은 쿠키의 토큰이라 aal만 읽습니다. (src/lib/auth/mfa.js)
  if (verifiedTotp(data.user)) {
    const { data: s } = await supabase.auth.getSession()
    if (!mfaSatisfied(data.user, s?.session?.access_token)) return null
  }
  return data.user
}

// 로그인해야 볼 수 있는 화면(마이페이지 등)에서 부릅니다. 로그인하지 않았으면 홈으로 보내 로그인 창을 열고,
// 로그인하면 next(지금 화면 경로)로 돌아옵니다(AuthContext의 consumeLoginRequestFromLocation).
export async function requireUser(next) {
  const user = await getServerUser()
  if (!user) redirect(`/?login=1&next=${encodeURIComponent(next)}`)
  return user
}

// seller 역할이 있고 판매자 상태가 '운영 중(active)'일 때만 통과합니다. 관리자가 판매를 정지하면
// 역할은 남아 있어도 생산자 센터·판매자 API가 바로 막힙니다. (src/lib/admin/sellers.js)
export async function getSellerUser() {
  const user = await getServerUser()
  if (!user) return null

  try {
    const [roles, profiles] = await Promise.all([
      db().from('user_roles').select('role').eq('user_id', user.id).eq('role', 'seller').limit(1),
      db().from('seller_profiles').select('status').eq('user_id', user.id).eq('status', 'active').limit(1),
    ])
    if (must(roles).length === 0 || must(profiles).length === 0) return null
  } catch {
    return null
  }

  return user
}
