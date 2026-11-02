import { after } from 'next/server'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'
import { addSellerProduct, listSellerProducts } from '@/lib/catalog/sellerProducts.js'

// 생산자 센터(/seller)에서 올린 상품을 저장·조회합니다.
// 여기 저장된 판매 중(active·soldout) 상품은 상추봇(/api/ai)이 다음 질문부터 바로 답변에 씁니다.
// 응답의 상품은 products 행 + options(product_options 행 배열) + facts(product_facts 행)입니다.
//
// GET  /api/products?farmerId=1&status=active   목록
//   status: draft·active·hidden·soldout 중 하나, 생략하면 손님에게 보이는 것(active·soldout), all이면 전부
// POST /api/products                            상품 올리기
//   { name, price, unit, stock, category, harvest_note, seller_note, legal: {...}, publish }
//   legal의 키는 product_facts 컬럼 이름입니다 (storage_type, food_type, ingredients …).
//   publish: false면 작성 중(draft)으로 저장 — 손님·상추봇에게 안 보입니다.
//
// 생산자 로그인이 붙기 전이라 누구나 부를 수 있습니다. 로그인이 생기면 세션 확인을 넣으세요.

export const GET = handle(async (request) => {
  const params = new URL(request.url).searchParams
  const status = params.get('status') ?? 'public'
  const farmerId = params.get('farmerId') ?? undefined
  const products = await listSellerProducts({ status: status === 'all' ? undefined : status, farmerId })
  return Response.json({ products })
})

export const POST = handle(async (request) => {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  try {
    const result = await addSellerProduct(body)
    if (result.error) return Response.json({ error: result.error }, { status: 400 })
    after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
    return Response.json({ product: result.product }, { status: 201 })
  } catch (error) {
    console.error('[api/products] 저장 실패', error)
    return Response.json({ error: '상품을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
})
