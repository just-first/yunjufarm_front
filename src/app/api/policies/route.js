import { handle } from '@/lib/api/handle.js'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { savePolicy } from '@/lib/content/policies.js'

// 약관·방침 새 버전 저장 (관리자 → 콘텐츠 관리 → 정책 페이지)
//
// POST /api/policies   { kind: 'terms' | 'privacy' | 'noemail', body, effectiveDate?: 'YYYY-MM-DD' }
//   응답: { item } — 저장된 policies 행. 버전 번호는 서버가 매깁니다.
// 손님 화면(/policy/{kind})은 DB를 직접 읽으므로 조회 API는 두지 않습니다.

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result = await savePolicy({ kind: body?.kind, body: body?.body, effectiveDate: body?.effectiveDate || undefined })
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json({ item: result.item }, { status: 201 })
})
