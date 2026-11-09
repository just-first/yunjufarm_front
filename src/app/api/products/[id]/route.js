import { after } from 'next/server'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'
import { requireProductOwner } from '@/lib/catalog/sellerAuth.js'
import {
  editSellerProduct,
  findSellerProduct,
  removeSellerProduct,
  updateSellerProduct,
} from '@/lib/catalog/sellerProducts.js'

// GET    /api/products/:id   상품 하나 (생산자 센터 '고치기'에서 폼을 채울 때)
// PUT    /api/products/:id   통째로 고치기 — 본문은 POST /api/products와 같습니다
// PATCH  /api/products/:id   { stock, price, status } 중 필요한 것만 — 품절 처리는 { stock: 0 } (판매 중인 모든 단위, status가 soldout으로 바뀜)
//                            price는 대표 단위에만 반영됩니다
//                            단위마다 수량을 따로 바꿀 때는 { stocks: { 단위 id: 수량 } } ('다시 팔기')
// DELETE /api/products/:id
//
// 넷 다 판매자 로그인 + 본인 상품(products.seller_id = 내 id)인지 DB에서 직접 확인한 뒤에만
// 처리합니다(src/lib/catalog/sellerAuth.js의 requireProductOwner). 작성 중·숨김 상품도 돌려주므로
// GET도 막습니다. 손님용 상품 정보는 상품 상세 화면(/products/{slug})이 따로 읽습니다.

const readJson = async (request) => {
  try {
    return await request.json()
  } catch {
    return null
  }
}
const badRequest = () => Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })

export const GET = handle(async (_request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  const product = await findSellerProduct(id)
  if (!product) return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })
  return Response.json({ product })
})

export const PUT = handle(async (request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  const body = await readJson(request)
  if (!body) return badRequest()

  const result = await editSellerProduct(id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  after(() => refreshKnowledge({ force: true }))
  // retired: 진행 중 주문이 있어 지우지 않고 판매중단으로 둔 단위 수
  return Response.json({ product: result.product, retired: result.retired })
})

export const PATCH = handle(async (request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  const body = await readJson(request)
  if (!body) return badRequest()

  const result = await updateSellerProduct(id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
  return Response.json({ product: result.product })
})

// 주문 기록이 있는 상품은 지우지 않고 숨깁니다. 그때는 200 { hidden: true }
export const DELETE = handle(async (_request, { params }) => {
  const { id } = await params
  const gate = await requireProductOwner(id)
  if (gate.error) return gate.error

  const result = await removeSellerProduct(id)
  if (!result) return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })
  after(() => refreshKnowledge({ force: true }))
  if (result === 'hidden') return Response.json({ hidden: true })
  return new Response(null, { status: 204 })
})
