import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { db, must } from '@/lib/db/supabase.js'
import { markDelivered } from '@/lib/shop/deliveryCheck.js'
import { carrierId, fetchTracking, trackingEnabled } from '@/lib/shop/tracker.js'
import { trackingUrl } from '@/lib/shop/tracking.js'

// 손님 '배송 상황 보기'
// GET /api/tracking?carrier=CJ대한통운&no=123456789012
//   → { enabled, url, delivered?, changed?, status?, events?: [{ time, status, description, location }] }
// 우리 가게에서 보낸 송장만 조회합니다(아무 송장이나 조회해 API를 쓰지 못하게). 배달 완료면 그 주문을 바로 '배송 완료'로 바꿉니다.
// 키가 없으면 enabled:false와 택배사 조회 주소만 돌려줍니다. 설명: docs/delivery-tracking.md

export const GET = handle(async (request) => {
  const params = new URL(request.url).searchParams
  const carrier = (params.get('carrier') ?? '').slice(0, 30)
  const no = (params.get('no') ?? '').slice(0, 50)
  if (!no) return Response.json({ error: '송장번호가 없어요.' }, { status: 400 })
  const url = trackingUrl(carrier, no)
  if (!trackingEnabled() || !carrierId(carrier)) return Response.json({ enabled: false, url })

  const ships = must(
    await db().from('shipments').select('order_id, orders!inner(status)').eq('tracking_no', no).eq('carrier', carrier).limit(20),
  )
  if (!ships.length) return Response.json({ error: '이 가게에서 보낸 송장이 아니에요.' }, { status: 404 })

  const blocked = await takeQuota(request, 'tracking')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  const t = await fetchTracking(carrier, no)
  if (t.skipped) return Response.json({ enabled: false, url })
  if (t.error) return Response.json({ enabled: true, url, error: '택배사 기록을 지금 불러오지 못했어요. 잠시 후 다시 봐 주세요.' })
  let changed = false
  if (t.delivered) {
    for (const s of ships) if (s.orders?.status === 'shipping' && (await markDelivered(s.order_id, t.deliveredAt))) changed = true
  }
  return Response.json({ enabled: true, url, delivered: t.delivered, changed, status: t.status, events: t.events })
})
