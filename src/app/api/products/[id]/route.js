import { handle } from '@/lib/api/handle.js'
import { removeSellerProduct, updateSellerProduct } from '@/lib/catalog/sellerProducts.js'

// PATCH  /api/products/:id   { stock, price, status } 중 필요한 것만 — 품절 처리는 { stock: 0 } (status가 soldout으로 바뀜)
// DELETE /api/products/:id

export const PATCH = handle(async (request, { params }) => {
  const { id } = await params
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
  if (!(await removeSellerProduct(id))) {
    return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })
  }
  return new Response(null, { status: 204 })
})
