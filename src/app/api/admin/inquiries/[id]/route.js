import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { answerInquiry } from '@/lib/shop/inquiries.js'

// 관리자 → 문의 관리 → 답변 (1:1 문의, 판매자 대신 답변)
// POST /api/admin/inquiries/:id  { body }  → { id }

export const POST = handle(async (request, { params }) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const result = await answerInquiry({ inquiryId: id, authorId: admin.id, role: 'admin', body: body?.body })
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
