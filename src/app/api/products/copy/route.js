import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { generateProductCopy } from '@/lib/ai/productCopy.js'
import { requireSeller, requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { toRows } from '@/lib/catalog/sellerProducts.js'

// 상품 등록 폼의 정보로 나머지 칸(소개 문구·태그·제철·원물)을 AI(Claude Sonnet)가 채웁니다.
// 생산자가 'AI로 채우기'를 누를 때만 부릅니다. 저장은 하지 않습니다. 생산자가 화면에서 확인·수정한 뒤 POST /api/products로 함께 저장합니다.
//
// POST /api/products/copy
//   본문: POST /api/products와 같은 상품 폼 { name, price, unit, quantity, category, harvest_note, seller_note, legal, details, farmerId }
//   응답: { copy, usedFacts, warnings, sourceHash, model, promptVersion, generatedAt }
//     copy: { summary, description[], taste, storage_tip, dishes[], tags[], seo_description, season, produce_item }
//     warnings: [{ field, type: 'banned'|'number', text, message }] — 생산자에게 확인을 부탁할 곳

// 한 번에 2원쯤 드는 Sonnet 호출이라 한도(src/lib/api/quota.js)를 둡니다. 같은 입력은 서버가 저장해 둔 결과를 줍니다.
// 판매자 로그인이 필요합니다. 한도는 로그인한 판매자만 쓰도록 로그인 확인 뒤에 셉니다.
export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const blocked = await takeQuota(request, 'copy')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  // 저장과 같은 검사를 거쳐 상품·사실 행을 만듭니다. 판매 시작 검사는 저장 때 하므로 여기선 뺍니다.
  const gate = await requireSellerAccount(body?.farmerId)
  if (gate.error) return gate.error
  const rows = toRows({ ...body, publish: false, copy: undefined, images: [] }, gate.account)
  if (rows.error) return Response.json({ error: rows.error }, { status: 400 })

  try {
    const result = await generateProductCopy(rows)
    return Response.json({ ...result, generatedAt: new Date().toISOString() })
  } catch (error) {
    console.error('[api/products/copy] 생성 실패', error)
    return Response.json({ error: 'AI가 문구를 쓰지 못했어요. 직접 적거나 잠시 후 다시 눌러 주세요.' }, { status: 502 })
  }
})
