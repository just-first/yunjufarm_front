import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { syncConsentsFromMetadata } from '@/lib/account/consents.js'

// POST /api/account/consents → { recorded }
// 로그인한 회원의 가입 동의(user_metadata.consents)를 consents 테이블에 옮깁니다. 이미 기록이 있으면 아무것도 안 합니다.
// 동의 내용은 요청 본문이 아니라 Supabase Auth가 확인한 사용자 정보에서 읽습니다.
export const POST = handle(async () => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  return Response.json({ recorded: await syncConsentsFromMetadata(user) })
})
