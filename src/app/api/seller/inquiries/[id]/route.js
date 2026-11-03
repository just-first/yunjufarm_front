import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { answerInquiry } from '@/lib/shop/inquiries.js'

// 생산자 센터 → 상품 문의에 답변
// POST /api/seller/inquiries/:id  { body }  → { id }   내 상품에 온 문의에만

export const POST = handle(async (request, { params }) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const { id } = await params
  const body = await request.json().catch(() => null)
  const result = await answerInquiry({ inquiryId: id, authorId: user.id, role: 'seller', body: body?.body })
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
