import 'server-only'

// 관리자용 API(예상 질문 추가·삭제 등)를 아무나 부르지 못하게 막습니다.
//
// 관리자 로그인이 아직 없어서 임시로 토큰 하나를 씁니다.
//   - .env.local에 ADMIN_API_TOKEN이 있으면: Authorization: Bearer <토큰> 이 맞아야 통과
//   - 없으면: 개발 서버(npm run dev)에서만 통과, 배포(production)에서는 전부 거절
// 상추봇이 읽는 내용을 바꾸는 API라서, 열어 두면 누구나 챗봇 답변을 조작할 수 있습니다.
// 관리자 로그인이 붙으면 이 함수 안쪽을 세션 확인으로 바꾸세요.

/** @returns {Response | null} 막아야 하면 응답, 통과면 null */
export function requireAdmin(request) {
  const token = process.env.ADMIN_API_TOKEN
  if (token) {
    if (request.headers.get('authorization') === `Bearer ${token}`) return null
    return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  }
  if (process.env.NODE_ENV !== 'production') return null
  return Response.json({ error: 'ADMIN_API_TOKEN이 설정되지 않아 배포 환경에서는 쓸 수 없습니다.' }, { status: 403 })
}
