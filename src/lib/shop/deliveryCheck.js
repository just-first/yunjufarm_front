import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { fallbackDays, fetchTracking, trackingEnabled } from '@/lib/shop/tracker.js'
import { alimtalkDelivered } from '@/lib/notify/orderAlimtalk.js'

// '배송 중' 주문을 택배사 기록으로 '배송 완료'로 바꿉니다. 예약 작업(orderJobs)과 손님 조회(/api/tracking)가 씁니다.
// 바꿀 때는 '지금도 배송 중일 때만'(eq status) 바꿔서 관리자 처리와 겹쳐도 안전합니다.

const DAY = 864e5

/** 주문 하나를 배달 완료로 (orders → delivered, 송장에 배달 시각). 바꿨으면 true */
export async function markDelivered(orderId, at) {
  const when = at ?? new Date().toISOString()
  const changed = must(await db().from('orders').update({ status: 'delivered' }).eq('id', orderId).eq('status', 'shipping').select('id'))
  if (!changed.length) return false
  must(await db().from('shipments').update({ delivered_at: when }).eq('order_id', orderId).is('delivered_at', null))
  alimtalkDelivered(orderId)
  return true
}

const latestShipment = (shipments) =>
  [...(shipments ?? [])].sort((a, b) => ((a.shipped_at ?? '') < (b.shipped_at ?? '') ? 1 : -1))[0] ?? null

/**
 * 예약 작업용: 배송 중인 주문들을 확인합니다.
 * - 키가 없으면: 예전처럼 모두 배송 완료로 정리
 * - 키가 있으면: 택배사 기록이 배달 완료면 그 시각으로, 발송 후 fallbackDays()가 지났으면 지금 시각으로 정리
 * @returns {Promise<{ delivered: number, checked: number, errors: number }>}
 */
export async function settleShippingOrders(limit = 300) {
  const rows = must(
    await db().from('orders').select('id, created_at, shipments(carrier, tracking_no, shipped_at)').eq('status', 'shipping').limit(limit),
  )
  const result = { delivered: 0, checked: 0, errors: 0 }
  const cutoff = Date.now() - fallbackDays() * DAY

  // 동시에 4건씩 (택배사 API에 몰리지 않게)
  const queue = [...rows]
  const worker = async () => {
    for (let o = queue.shift(); o; o = queue.shift()) {
      const ship = latestShipment(o.shipments)
      const shippedAt = Date.parse(ship?.shipped_at ?? o.created_at)
      let at = null
      if (trackingEnabled() && ship?.tracking_no) {
        result.checked++
        const t = await fetchTracking(ship.carrier, ship.tracking_no)
        if (t.error) result.errors++
        if (t.delivered) at = t.deliveredAt ?? new Date().toISOString()
      }
      if (!at && (!trackingEnabled() || shippedAt < cutoff)) at = new Date().toISOString()
      if (at && (await markDelivered(o.id, at))) result.delivered++
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  return result
}
