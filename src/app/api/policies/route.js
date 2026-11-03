import { handle } from '@/lib/api/handle.js'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { currentPolicies, savePolicy } from '@/lib/content/policies.js'

// 약관·방침
//
// GET /api/policies?kinds=terms,privacy,marketing   (누구나)
//   응답: { policies: { terms: { version, body, effective_at } | null, ... } } — 지금 시행 중인 버전.
//   회원가입 창의 동의 항목이 씁니다. 손님 화면(/policy/{kind})은 서버에서 DB를 직접 읽습니다.
//
// POST /api/policies   { kind: 'terms' | 'privacy' | 'noemail' | 'marketing', body, effectiveDate?: 'YYYY-MM-DD' }  (관리자)
//   응답: { item } — 저장된 policies 행. 버전 번호는 서버가 매깁니다.

export const GET = handle(async (request) => {
  const kinds = (new URL(request.url).searchParams.get('kinds') ?? '').split(',').map((k) => k.trim()).filter(Boolean)
  return Response.json({ policies: await currentPolicies(kinds) })
})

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
