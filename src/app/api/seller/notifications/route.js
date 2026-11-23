import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { getSellerAlertSettings, setSellerNotifyOrders } from '@/lib/seller/alerts.js'
import { listUnreadNotifications, markNotificationsRead } from '@/lib/shop/notifications.js'

// 판매자 알림 (판매자 센터 위쪽 · 판매자 정보의 '알림 메일 받기'). 본인 것만.
//
// GET   /api/seller/notifications                → { notifications }  안 읽은 판매자 알림(새 주문·발송 기한·새 문의)
// GET   /api/seller/notifications?settings=1     → { settings: { notifyOrders, email, ready } }  알림 메일 설정
// PATCH /api/seller/notifications  { ids? }      → { ok: true }  읽음 표시 (ids가 없으면 판매자 알림 전부)
//                                  { notifyOrders: boolean } → { notifyOrders }  알림 메일 받기 켜기·끄기

export const GET = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error
  if (new URL(request.url).searchParams.get('settings') === '1') {
    return Response.json({ settings: await getSellerAlertSettings(user.id) })
  }
  return Response.json({ notifications: await listUnreadNotifications(user.id, { seller: true }) })
})

export const PATCH = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const body = await request.json().catch(() => ({}))
  if (body && 'notifyOrders' in body) {
    const result = await setSellerNotifyOrders(user.id, body.notifyOrders)
    if (result.error) return Response.json({ error: result.error }, { status: result.status })
    return Response.json(result)
  }
  return Response.json(await markNotificationsRead(user.id, body?.ids, { seller: true }))
})
