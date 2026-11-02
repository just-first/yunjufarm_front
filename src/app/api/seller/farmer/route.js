import { handle } from '@/lib/api/handle.js'
import { updateFarmer } from '@/lib/catalog/sellerAccount.js'

// PATCH /api/seller/farmer   농가 소개 저장 (상품 상세의 '농가 이야기')
//   { farmerId, name, region, years, quote, story(빈 줄로 문단 구분), image(상품 사진과 같은 /api/products/images 주소) }
//
// 생산자 로그인이 붙기 전이라 누구나 부를 수 있습니다. 로그인이 생기면 세션의 판매자만 고치게 바꾸세요.

export const PATCH = handle(async (request) => {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result = await updateFarmer(body?.farmerId ?? undefined, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ farmer: result.farmer })
})
