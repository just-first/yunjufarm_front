import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { createReview, listMyReviews } from '@/lib/shop/reviews.js'

// 구매 후기 (로그인한 구매자)
//
// GET  /api/reviews                                   → { writable: [쓸 수 있는 상품 줄], written: [내 후기] }
// POST /api/reviews  { orderItemId, rating, body, images? }  → { id }   받은 주문(배송 완료·구매 확정)의 상품에만. images: 사진 주소 최대 3장

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return needLogin()
  return Response.json(await listMyReviews(user.id))
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  const result = await createReview(user.id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result, { status: 201 })
})
