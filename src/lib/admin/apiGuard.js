import 'server-only'
import { ADMIN_ACCESS_COOKIE, getAdminUser } from './session.js'

// 관리자용 API(예상 질문 추가·삭제 등)를 아무나 부르지 못하게 막습니다.
//
// /api/auth/admin/login이 심어준 HttpOnly 쿠키(admin_sb_access_token)를 읽어 Supabase
// Auth로 검증하고, user_roles에 admin 권한이 있는 사용자만 통과시킵니다. 예전에 쓰던
// ADMIN_API_TOKEN 환경변수·비-운영 환경 우회는 실제 관리자 로그인이 생겼으므로 더 이상
// 인증 수단으로 쓰지 않습니다. 상추봇이 읽는 내용을 바꾸는 API라서, 열어 두면 누구나
// 챗봇 답변을 조작할 수 있습니다.

/** 요청을 보낸 관리자. 관리자가 아니면 null (누가 처리했는지 남겨야 할 때) */
export function adminFromRequest(request) {
  return getAdminUser(request.cookies.get(ADMIN_ACCESS_COOKIE)?.value)
}

/** @returns {Promise<Response | null>} 막아야 하면 응답, 통과면 null */
export async function requireAdmin(request) {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  return null
}
