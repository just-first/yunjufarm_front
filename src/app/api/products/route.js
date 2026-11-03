import { handle } from '@/lib/api/handle.js'
import { addSellerProduct, listSellerProducts } from '@/lib/catalog/sellerProducts.js'
import { requireSellerWithFarmer } from '@/lib/catalog/sellerAuth.js'

// 생산자 센터(/seller)에서 올린 상품을 저장·조회합니다.
// 여기 저장된 판매 중(active·soldout) 상품은 상추봇(/api/ai)이 다음 질문부터 바로 답변에 씁니다.
// 응답의 상품은 products 행 + options(product_options 행 배열) + facts(product_facts 행)입니다.
//
// GET  /api/products?farmerId=1&status=active   목록
//   status 생략·public·active·soldout — 로그인 없이 공개(손님·상추봇용). farmerId로 그 농가 것만 볼 수 있습니다.
//   status all·draft·hidden — 작성 중·숨김 상품이 섞여 있어 공개하면 안 됩니다. 로그인(seller 권한)한
//     판매자 본인 상품만 돌려주고, farmerId 쿼리는 무시합니다(소유권은 세션으로만 정합니다).
//   그 밖의 값은 400으로 거절합니다.
// POST /api/products                            상품 올리기 — 로그인(seller 권한) 필요
//   { name, price, unit, stock, category, harvest_note, seller_note, legal: {...}, publish }
//   legal의 키는 product_facts 컬럼 이름입니다 (storage_type, food_type, ingredients …).
//   publish: false면 작성 중(draft)으로 저장 — 손님·상추봇에게 안 보입니다.
//
// POST는 요청에 farmerId가 들어 있어도 쓰지 않습니다 — 로그인한 세션(getSellerUser())으로
// 확인된 사용자의 실제 농가(farmers.seller_id = 내 id)만 상품 소유자로 씁니다
// (src/lib/catalog/sellerAuth.js 참고). 그 농가가 DB에 없으면(정상 승인이면 항상 있어야
// 함 — 0012의 승인 트리거가 자동으로 만듭니다) 임의로 다른 농가에 연결하지 않고 403으로
// 거절합니다.

const PUBLIC_STATUS_PARAMS = new Set(['public', 'active', 'soldout'])
const PRIVATE_STATUS_PARAMS = new Set(['all', 'draft', 'hidden'])

export const GET = handle(async (request) => {
  const params = new URL(request.url).searchParams
  const status = params.get('status') ?? 'public'

  if (PUBLIC_STATUS_PARAMS.has(status)) {
    const farmerId = params.get('farmerId') ?? undefined
    const products = await listSellerProducts({ status, farmerId })
    return Response.json({ products })
  }

  if (!PRIVATE_STATUS_PARAMS.has(status)) {
    return Response.json(
      { error: `status는 ${[...PUBLIC_STATUS_PARAMS, ...PRIVATE_STATUS_PARAMS].join(', ')} 중 하나입니다.` },
      { status: 400 },
    )
  }

  // draft·hidden·all은 작성 중·숨김 상품을 포함하므로 로그인한 판매자 본인 것만 보여줍니다.
  // farmerId 쿼리가 와도 쓰지 않고, 세션으로 확인된 seller_id로만 걸러서 DB 조회 단계에서
  // 다른 판매자의 상품이 섞여 들어오지 못하게 합니다.
  const gate = await requireSellerWithFarmer()
  if (gate.error) return gate.error

  const products = await listSellerProducts({
    status: status === 'all' ? undefined : status,
    sellerId: gate.user.id,
  })
  return Response.json({ products })
})

export const POST = handle(async (request) => {
  const gate = await requireSellerWithFarmer()
  if (gate.error) return gate.error

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  try {
    const result = await addSellerProduct(body, { sellerId: gate.user.id, farmerId: gate.farmer.id })
    if (result.error) return Response.json({ error: result.error }, { status: 400 })
    return Response.json({ product: result.product }, { status: 201 })
  } catch (error) {
    console.error('[api/products] 저장 실패', error)
    return Response.json({ error: '상품을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
})
