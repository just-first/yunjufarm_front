import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 회원 알림(notifications). 닫거나 눌러서 이동하면 읽음으로 바뀝니다.
// - 손님 알림: 예약 작업(src/lib/shop/orderJobs.js)이 남기는 '구매 후기 요청' → 마이페이지 위쪽
// - 판매자 알림: 새 주문·발송 기한·새 문의(src/lib/seller/alerts.js) → 판매자 센터 위쪽 (seller: true)

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

/** 판매자 센터에만 보이는 알림 종류 */
export const SELLER_KINDS = ['order_paid', 'ship_due', 'ship_late', 'inquiry_received']

/** 판매자 알림만, 또는 판매자 알림을 뺀 나머지만 */
const onlyFor = (query, seller) =>
  seller ? query.in('kind', SELLER_KINDS) : query.not('kind', 'in', `(${SELLER_KINDS.join(',')})`)

/** 안 읽은 알림 (최근 것부터 20개). seller: true면 판매자 알림만, 아니면 판매자 알림을 뺀 것 */
export async function listUnreadNotifications(userId, { seller = false } = {}) {
  const rows = must(
    await onlyFor(
      db().from('notifications').select('id, kind, title, body, link, created_at').eq('user_id', userId).is('read_at', null),
      seller,
    )
      .order('created_at', { ascending: false })
      .limit(20),
  )
  return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, createdAt: n.created_at }))
}

/** 읽음 표시. ids가 없으면 안 읽은 알림 전부(seller에 따라 판매자 알림만 / 나머지만). 본인 것만 바뀝니다. */
export async function markNotificationsRead(userId, ids, { seller = false } = {}) {
  let query = onlyFor(db().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null), seller)
  if (Array.isArray(ids)) {
    const list = ids.filter(isUuid).slice(0, 50)
    if (!list.length) return { ok: true }
    query = query.in('id', list)
  }
  must(await query)
  return { ok: true }
}
