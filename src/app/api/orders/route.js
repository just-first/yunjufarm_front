import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { createGuestBuyer, parseGuest, rememberGuestOrder, removeGuestBuyer } from '@/lib/shop/guestOrders.js'
import { createOrder, listMyOrders } from '@/lib/shop/orders.js'
import { db } from '@/lib/db/supabase.js'
import { isMissingColumn } from '@/lib/db/missingColumn.js'
import { visitKeyOf } from '@/lib/visits.js'

// 구매자 주문
// GET  /api/orders   → { orders: [...] } 마이페이지 주문 목록 (회원만, src/lib/shop/orderView.js 모양)
// POST /api/orders   { items: [{productId, option, qty}], receiver: {name, phone, address, detail, memo}, expectedTotal,
//                      guest?: {name, phone, password, agreed} }  ← 로그인하지 않았을 때만 (비회원 주문)
//                    → { orderId, amount, orderName } 토스 결제창에 그대로 넘깁니다.

const login = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return login()
  return Response.json({ orders: await listMyOrders(user.id) })
})

export const POST = handle(async (request) => {
  const body = await request.json().catch(() => null)
  const user = await getServerUser()
  if (user) {
    const result = await createOrder(user.id, body)
    if (result.error) return Response.json({ error: result.error }, { status: result.status })
    await rememberVisit(request, result.orderId)
    return Response.json(result)
  }

  // 비회원 주문: 비회원 구매자 계정을 만들어 주문하고, 이 브라우저에 주문 쿠키를 줍니다. (src/lib/shop/guestOrders.js)
  if (!body?.guest) return login()
  const guest = parseGuest(body.guest)
  if (guest.error) return Response.json({ error: guest.error }, { status: 400 })
  const blocked = await takeQuota(request, 'guestOrder')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  const buyerId = await createGuestBuyer(guest)
  let result
  try {
    result = await createOrder(buyerId, body)
  } catch (error) {
    await removeGuestBuyer(buyerId)
    throw error
  }
  if (result.error) {
    await removeGuestBuyer(buyerId)
    return Response.json({ error: result.error }, { status: result.status })
  }
  await rememberGuestOrder(result.orderId)
  await rememberVisit(request, result.orderId)
  return Response.json(result)
})

/** 주문에 그날의 방문 키를 남깁니다 (유입 경로별 주문 수). visit_key 칸(0034)이 없거나 실패해도 주문은 그대로 진행합니다. */
async function rememberVisit(request, orderId) {
  const key = visitKeyOf(request)
  if (!key || !orderId) return
  const { error } = await db().from('order_groups').update({ visit_key: key }).eq('id', orderId)
  if (error && !isMissingColumn(error)) console.error('[orders] 방문 키를 남기지 못했습니다', error.message)
}
