import { handle } from '@/lib/api/handle.js'
import { updateSellerProfile } from '@/lib/catalog/sellerAccount.js'

// PATCH /api/seller/profile   판매자 정보(/seller/settings) 저장
//   { farmerId, shopName, ceo, bizNumber, mailOrderNumber, address, contactPhone, contactEmail }
//
// 생산자 로그인이 붙기 전이라 누구나 부를 수 있습니다. 로그인이 생기면 세션의 판매자만 고치게 바꾸세요.

export const PATCH = handle(async (request) => {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result = await updateSellerProfile(body?.farmerId ?? undefined, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ profile: result.profile })
})
