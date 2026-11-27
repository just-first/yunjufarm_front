import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { db, must } from '@/lib/db/supabase.js'
import { ADMIN_ACCESS_COOKIE, unsealAdminCookie } from './cookies.js'
import { mfaSatisfied } from './mfa.js'

// 쿠키 이름·심기·서명은 ./cookies.js 한 곳에서 정합니다.
export { ADMIN_ACCESS_COOKIE }

// getUser(token)만 쓰는 일회용 클라이언트입니다. publishable key만 쓰고 세션을 저장하지
// 않습니다(/api/auth/admin/login의 authClient()와 같은 이유 — RLS 우회 권한은 여기서 필요 없음).
function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

// 관리자 접근 쿠키 값(토큰.서명) 하나로 "관리자 로그인 화면에서 받은 세션인지"(서명), "로그인이 아직 유효한지"와 "그 사용자가 실제로 admin
// 권한을 가졌는지"를 모두 서버에서 확인합니다.
//
// getUser(token)은 매번 Supabase Auth 서버에 직접 묻습니다 — 로그아웃되거나(세션 revoke)
// 만료된 토큰은 여기서 그대로 걸러지므로, 로그아웃·만료 후 접근 차단이 별도 처리 없이
// 자동으로 됩니다. user_roles 조회는 admin 권한이 나중에 회수된 경우까지 막는 두 번째 확인입니다.
//
// 실패 이유(토큰 없음/만료/권한 없음)를 구분하지 않고 항상 null만 돌려줍니다 — 호출하는
// 쪽(apiGuard, 관리자 레이아웃)이 이유를 넘겨받아 사용자에게 다르게 보여주는 일이 없도록
// 하기 위해서입니다(관리자 데이터는 통과/차단 둘 중 하나일 뿐, 중간 상태를 노출하지 않습니다).
export async function getAdminUser(cookieValue) {
  const accessToken = unsealAdminCookie(cookieValue)
  if (!accessToken) return null

  const client = authClient()
  if (!client) return null

  const { data, error } = await client.auth.getUser(accessToken)
  if (error || !data.user) return null
  // 2단계 인증을 켠 계정인데 코드 확인 전(aal1) 토큰이면 막습니다. (src/lib/admin/mfa.js)
  if (!mfaSatisfied(data.user, accessToken)) return null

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

// 접근 토큰(JWT) 안의 session_id. 서명 검증은 하지 않습니다 — 방금 Supabase에서 받은 토큰이나
// 서버 서명 쿠키에서 꺼낸 토큰에만 씁니다.
function sessionIdOf(accessToken) {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split('.')[1], 'base64url').toString('utf8'))
    return typeof payload.session_id === 'string' ? payload.session_id : null
  } catch {
    return null
  }
}

/**
 * 관리자 로그인으로 만든 세션을 기록합니다. DB의 is_admin()은 이 세션의 토큰에만 true라서(0023),
 * 같은 계정으로 쇼핑몰에 로그인한 세션은 DB에서 관리자 권한이 없습니다.
 */
export async function registerAdminSession(accessToken, userId) {
  const sessionId = sessionIdOf(accessToken)
  if (!sessionId) throw new Error('관리자 세션 번호를 읽지 못했습니다.')
  must(await db().from('admin_sessions').upsert({ session_id: sessionId, user_id: userId }))
}

/** 로그아웃할 때 기록을 지웁니다. (세션이 지워지면 DB에서도 함께 지워지지만, 끊기 실패에 대비) */
export async function forgetAdminSession(accessToken) {
  const sessionId = sessionIdOf(accessToken)
  if (sessionId) await db().from('admin_sessions').delete().eq('session_id', sessionId)
}
