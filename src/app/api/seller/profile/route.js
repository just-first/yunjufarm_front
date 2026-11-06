import { handle } from '@/lib/api/handle.js'
import { updateSellerProfile } from '@/lib/catalog/sellerAccount.js'
import { requireSellerAccount } from '@/lib/catalog/sellerAuth.js'

// PATCH /api/seller/profile   판매자 정보(/seller/settings) 저장
//   { farmerId, shopName, ceo, bizNumber, mailOrderNumber, address, contactPhone, contactEmail,
//     shippingFee, freeShippingOver }  — 배송비 두 칸은 빼고 보내면 그대로 둡니다. freeShippingOver ''이면 무료배송 없음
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

  const result = await updateSellerProfile(gate.account.farmer.uuid, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ profile: result.profile })
})
