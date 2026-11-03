import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { listSellerInquiries } from '@/lib/shop/inquiries.js'
import { listSellerReviews } from '@/lib/shop/reviews.js'

// 생산자 센터 → 문의·후기함
// GET /api/seller/inbox  → { inquiries, reviews }  내 상품에 온 문의와 후기

export const GET = handle(async () => {
  const { user, error } = await requireSeller()
  if (error) return error
  const [inquiries, reviews] = await Promise.all([listSellerInquiries(user.id), listSellerReviews(user.id)])
  return Response.json({ inquiries, reviews })
})
