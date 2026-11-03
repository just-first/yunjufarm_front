import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { db, must } from '@/lib/db/supabase.js'

// /api/auth/admin/login이 심어주는 HttpOnly 쿠키 이름입니다. login·logout 라우트가
// 반드시 같은 이름을 써야 하므로 여기 한 곳에서만 정의하고 가져다 씁니다.
export const ADMIN_ACCESS_COOKIE = 'admin_sb_access_token'
export const ADMIN_REFRESH_COOKIE = 'admin_sb_refresh_token'

// getUser(token)만 쓰는 일회용 클라이언트입니다. publishable key만 쓰고 세션을 저장하지
// 않습니다(/api/auth/admin/login의 authClient()와 같은 이유 — RLS 우회 권한은 여기서 필요 없음).
function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

// 관리자 쿠키의 접근 토큰 하나로 "로그인이 아직 유효한지"와 "그 사용자가 실제로 admin
// 권한을 가졌는지"를 모두 서버에서 확인합니다.
//
// getUser(token)은 매번 Supabase Auth 서버에 직접 묻습니다 — 로그아웃되거나(세션 revoke)
// 만료된 토큰은 여기서 그대로 걸러지므로, 로그아웃·만료 후 접근 차단이 별도 처리 없이
// 자동으로 됩니다. user_roles 조회는 admin 권한이 나중에 회수된 경우까지 막는 두 번째 확인입니다.
//
// 실패 이유(토큰 없음/만료/권한 없음)를 구분하지 않고 항상 null만 돌려줍니다 — 호출하는
// 쪽(apiGuard, 관리자 레이아웃)이 이유를 넘겨받아 사용자에게 다르게 보여주는 일이 없도록
// 하기 위해서입니다(관리자 데이터는 통과/차단 둘 중 하나일 뿐, 중간 상태를 노출하지 않습니다).
export async function getAdminUser(accessToken) {
  if (!accessToken) return null

  const client = authClient()
  if (!client) return null

  const { data, error } = await client.auth.getUser(accessToken)
  if (error || !data.user) return null

  try {
    const roles = must(
      await db().from('user_roles').select('role').eq('user_id', data.user.id).eq('role', 'admin').limit(1),
    )
    if (roles.length === 0) return null
  } catch {
    return null
  }

  return data.user
}
