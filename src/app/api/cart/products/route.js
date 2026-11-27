import { handle } from '@/lib/api/handle.js'
import { isSlug } from '@/lib/catalog/sellerProducts.js'
import { describeCartProducts } from '@/lib/shop/cartProducts.js'

// 장바구니·주문서 줄마다 가격·재고·판매자·배송비를 계산할 상품 정보입니다. 로그인 없이 씁니다.
//
// GET /api/cart/products?ids=slug1,slug2  → { products: { [slug]: { name, image, options, seller, ... } } }
// 손님에게 보이지 않는 상품은 빠집니다.

export const GET = handle(async (request) => {
  const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  // 따옴표·괄호 같은 글자가 섞이면 DB 필터 문법이 깨져 500이 났습니다. 상품 주소 모양이 아니면 400입니다.
  if (!ids.every(isSlug)) return Response.json({ error: 'ids는 상품 주소(slug)를 쉼표로 이은 값이어야 합니다.' }, { status: 400 })
  return Response.json({ products: await describeCartProducts(ids) })
})
