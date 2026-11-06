import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { getSellerSettlements, updateSettlementAccount } from '@/lib/seller/orders.js'

// 생산자 센터 → 정산 내역
// GET   /api/seller/settlements  → { settlements, upcoming, account, commissionRate }
// PATCH /api/seller/settlements  { bank, account, holder } → { account }  정산 받을 계좌 등록·변경

export const GET = handle(async () => {
  const { user, error } = await requireSeller()
  if (error) return error
  return Response.json(await getSellerSettlements(user.id))
})

export const PATCH = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const result = await updateSettlementAccount(user.id, await request.json().catch(() => null))
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
