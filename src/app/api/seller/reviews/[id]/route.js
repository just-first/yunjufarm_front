import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { replyReview } from '@/lib/shop/reviews.js'

// 생산자 센터 → 후기에 답글 (빈 값이면 답글 지우기)
// PATCH /api/seller/reviews/:id  { reply }  → { id }   내 상품의 후기에만

export const PATCH = handle(async (request, { params }) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const { id } = await params
  const body = await request.json().catch(() => null)
  const result = await replyReview(user.id, id, body?.reply)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
