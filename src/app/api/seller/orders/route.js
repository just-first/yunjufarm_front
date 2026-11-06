import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { listSellerOrders } from '@/lib/seller/orders.js'

// 생산자 센터 → 주문 확인
// GET /api/seller/orders  → { orders }  내 판매 주문 (결제 전 주문은 빠짐)

export const GET = handle(async () => {
  const { user, error } = await requireSeller()
  if (error) return error
  return Response.json({ orders: await listSellerOrders(user.id) })
})
