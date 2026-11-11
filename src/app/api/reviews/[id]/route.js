import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { updateReview } from '@/lib/shop/reviews.js'

// 내 후기 고치기
// PATCH /api/reviews/:id  { rating, body, images? }  → { id }   images를 빼면 사진은 그대로

export const PATCH = handle(async (request, { params }) => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  const result = await updateReview(user.id, id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
