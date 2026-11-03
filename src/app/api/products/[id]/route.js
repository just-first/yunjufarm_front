import { handle } from '@/lib/api/handle.js'
import { removeSellerProduct, updateSellerProduct } from '@/lib/catalog/sellerProducts.js'
import { requireProductOwner } from '@/lib/catalog/sellerAuth.js'

// PATCH  /api/products/:id   { stock, price, status } 중 필요한 것만 — 품절 처리는 { stock: 0 } (status가 soldout으로 바뀜)
// DELETE /api/products/:id
//
// 둘 다 로그인 + 본인 상품(products.seller_id = 내 id)인지 DB에서 직접 확인한 뒤에만
// 처리합니다(src/lib/catalog/sellerAuth.js의 requireProductOwner). 요청 경로의 id
// 말고는 아무 값도 소유권 증거로 쓰지 않고, 확인에 실패하면 updateSellerProduct·
// removeSellerProduct를 아예 호출하지 않습니다.

export const PATCH = handle(async (request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result = await updateSellerProduct(id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ product: result.product })
})

export const DELETE = handle(async (_request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  if (!(await removeSellerProduct(id))) {
    return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })
  }
  return new Response(null, { status: 204 })
})
