import { handle } from '@/lib/api/handle.js'
import { updateFarmer } from '@/lib/catalog/sellerAccount.js'
import { requireSellerAccount } from '@/lib/catalog/sellerAuth.js'

// PATCH /api/seller/farmer   농가 소개 저장 (상품 상세의 '농가 이야기')
//   { farmerId, name, region, years, quote, story(빈 줄로 문단 구분), image(상품 사진과 같은 /api/products/images 주소) }
// 판매자 로그인이 필요하고, farmerId는 본인 농가만 받습니다(없으면 첫 농가).

export const PATCH = handle(async (request) => {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const gate = await requireSellerAccount(body?.farmerId)
  if (gate.error) return gate.error

  const result = await updateFarmer(gate.account.farmer.uuid, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ farmer: result.farmer })
})
