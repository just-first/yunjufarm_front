import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { sellerOrderAction } from '@/lib/seller/orders.js'

// PATCH /api/seller/orders/{id}  { action: 'prepare' | 'ship' | 'tracking' | 'cancel' | 'claim' | 'returnTracking', carrier?, trackingNo?, reason?, decision?, note? }
// → { item, message }  본인 주문만 처리합니다. (src/lib/seller/orders.js)

export const PATCH = handle(async (request, { params }) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const { id } = await params
  const body = await request.json().catch(() => null)
  const result = await sellerOrderAction(user.id, id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
