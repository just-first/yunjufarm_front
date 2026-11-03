import { handle } from '@/lib/api/handle.js'
import { describeCartProducts } from '@/lib/shop/cartProducts.js'

// 장바구니·주문서 줄마다 가격·재고·판매자·배송비를 계산할 상품 정보입니다. 로그인 없이 씁니다.
//
// GET /api/cart/products?ids=slug1,slug2  → { products: { [slug]: { name, image, options, seller, ... } } }
// 손님에게 보이지 않는 상품은 빠집니다.

export const GET = handle(async (request) => {
  const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return Response.json({ products: await describeCartProducts(ids) })
})
