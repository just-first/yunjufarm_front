import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { getOrderRules } from '@/lib/settings/site.js'
import { sendEmail, simpleHtml, siteUrl } from '@/lib/notify/email.js'
import { remindShipping } from '@/lib/seller/alerts.js'
import { autoCancelLateOrders } from '@/lib/admin/lateOrders.js'
import { settleShippingOrders } from '@/lib/shop/deliveryCheck.js'
import { recheckStuckPayments } from '@/lib/shop/orders.js'
import { fetchAll } from '@/lib/db/fetchAll.js'

// 주문 자동 처리 (예약 작업 /api/cron/orders 가 한 시간마다 부릅니다)
//
// 1) 배송 중 → 배송 완료: 택배 조회 키가 있으면 택배사 기록이 배달 완료인 주문만(기록이 끝내 없으면 며칠 뒤),
//    키가 없으면 모두 배송 완료로 정리합니다. (src/lib/shop/deliveryCheck.js)
// 1-1) 결제 재확인: 승인 응답이 끊겨 결과를 모르는 결제를 토스에 다시 물어 승인·실패로 정리합니다. (src/lib/shop/orders.js)
// 2) 결제 대기 만료: 관리자 → 설정의 '결제 대기 주문 자동 취소(분)'이 지나도록 결제 시도가 없는(또는 실패만 한) 주문을 취소합니다.
//    재고는 결제 승인 때 빠지므로 되돌릴 것이 없습니다. 가상계좌 입금 대기(결제 'ready')는 건드리지 않습니다.
// 3) 자동 구매 확정: 배송 완료된 지 '자동 구매 확정(일)'이 지난 주문을 구매 확정합니다. 반품 신청 중인 주문은 그대로 둡니다.
// 4) 구매 후기 요청: 배송 완료된 지 '구매 후기 요청(일)'이 지났는데 후기를 안 쓴 상품이 있으면 사이트 알림을 남기고,
//    메일 설정(RESEND_API_KEY)이 있으면 메일도 보냅니다. 주문마다 한 번만 보냅니다.
// 5) 판매자 발송 기한 알림: 오늘이 발송 기한이거나 기한이 지난 미발송 주문을 판매자에게 알립니다. (src/lib/seller/alerts.js)
//
// 모든 갱신은 '지금 상태가 그대로일 때만' 바꿔서(eq status) 손님·판매자 처리와 겹쳐도 안전합니다.

const DAY = 864e5
const BATCH = 500
const ago = (ms) => new Date(Date.now() - ms).toISOString()

/** 주문의 배송 완료 시각 (없으면 발송 시각 → 주문 시각) */
const deliveredAt = (o) => {
  const times = (o.shipments ?? []).map((s) => s.delivered_at ?? s.shipped_at).filter(Boolean).sort()
  return times.at(-1) ?? o.created_at
}

async function expirePending(minutes) {
  if (!minutes) return 0
  const rows = must(
    await db().from('orders').select('group_id').eq('status', 'pending').lt('created_at', ago(minutes * 6e4)).limit(BATCH),
  )
  const groupIds = [...new Set(rows.map((r) => r.group_id))]
  if (!groupIds.length) return 0
  // 결제 시도가 살아 있는 주문(가상계좌 입금 대기 등)은 빼고, 실패한 시도만 있거나 시도가 없는 주문만 취소합니다.
  const payments = must(await db().from('payments').select('group_id, status').in('group_id', groupIds))
  const busy = new Set(payments.filter((p) => p.status !== 'failed').map((p) => p.group_id))
  const stale = groupIds.filter((id) => !busy.has(id))
  if (!stale.length) return 0
  const changed = must(
    await db().from('orders').update({ status: 'cancelled' }).in('group_id', stale).eq('status', 'pending').select('id'),
  )
  return changed.length
}

async function autoConfirm(days) {
  if (!days) return 0
  const rows = await fetchAll(() =>
    db().from('orders').select('id, created_at, shipments(shipped_at, delivered_at)').eq('status', 'delivered').order('id'),
  )
  const due = rows.filter((o) => deliveredAt(o) < ago(days * DAY)).map((o) => o.id)
  let count = 0
  // id 목록이 URL에 실리므로 200개씩 나눠 바꿉니다.
  for (let i = 0; i < due.length; i += 200) {
    const changed = must(
      await db()
        .from('orders')
        .update({ status: 'confirmed', confirmed_at: new Date().toISOString() })
        .in('id', due.slice(i, i + 200))
        .eq('status', 'delivered')
        .select('id'),
    )
    count += changed.length
  }
  return count
}

/** 받는 사람 이메일 (탈퇴한 계정은 빼고) */
async function emailOf(userId) {
  const { data } = await db().auth.admin.getUserById(userId)
  const email = data?.user?.email
  return email && !email.endsWith('.invalid') ? email : null
}

async function requestReviews(days) {
  if (!days) return { notified: 0, emailed: 0 }
  // 너무 오래된 주문까지 매번 보지 않게 30일 창 안에서만 봅니다.
  const rows = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, group_id, created_at, shipments(shipped_at, delivered_at), order_items(id, product_name, reviews(id)), order_groups!inner(buyer_id)')
      .in('status', ['delivered', 'confirmed'])
      .gt('created_at', ago((days + 30) * DAY))
      .order('id'),
  )
  const due = rows.filter((o) => {
    const at = deliveredAt(o)
    return at < ago(days * DAY) && at > ago((days + 30) * DAY) && o.order_groups?.buyer_id
  })
  const candidates = due
    .map((o) => ({ order: o, items: (o.order_items ?? []).filter((i) => !(i.reviews ?? []).length) }))
    .filter((c) => c.items.length)
  if (!candidates.length) return { notified: 0, emailed: 0 }

  const links = candidates.map((c) => `/mypage?tab=reviews&order=${c.order.id}`)
  const sent = new Set(
    must(await db().from('notifications').select('link').eq('kind', 'review_request').in('link', links)).map((n) => n.link),
  )

  let notified = 0
  let emailed = 0
  for (const { order, items } of candidates) {
    const link = `/mypage?tab=reviews&order=${order.id}`
    if (sent.has(link)) continue
    const userId = order.order_groups.buyer_id
    const first = items[0].product_name
    const title = '받으신 상품은 어떠셨나요?'
    const body = items.length > 1 ? `${first} 외 ${items.length - 1}개 상품에 구매 후기를 남겨 주세요.` : `${first}에 구매 후기를 남겨 주세요.`
    const inserted = must(
      await db().from('notifications').insert({ user_id: userId, kind: 'review_request', title, body, link }).select('id').single(),
    )
    notified++

    const to = await emailOf(userId)
    if (!to) continue
    const result = await sendEmail({
      to,
      subject: `[윤주농장] ${title}`,
      html: simpleHtml({ title, lines: [body, '후기는 다른 손님과 농부님께 큰 도움이 됩니다.'], link: { href: `${siteUrl()}${link}`, label: '구매 후기 쓰기' } }),
    })
    if (result.sent) {
      emailed++
      must(await db().from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', inserted.id))
    }
  }
  return { notified, emailed }
}

/** 예약 작업 한 번 돌리기. 한 단계가 실패해도 나머지는 계속합니다. */
export async function runOrderJobs() {
  const rules = await getOrderRules()
  const steps = {
    delivered: () => settleShippingOrders(),
    paymentRecheck: () => recheckStuckPayments(),
    expired: () => expirePending(rules.pendingExpireMin),
    confirmed: () => autoConfirm(rules.autoConfirmDays),
    reviewRequests: () => requestReviews(rules.reviewRequestDays),
    shipReminders: () => remindShipping(),
    // AUTO_CANCEL_LATE_DAYS가 있을 때만 실제로 취소합니다 (src/lib/admin/lateOrders.js)
    lateCancels: () => autoCancelLateOrders(),
  }
  const result = {}
  for (const [key, run] of Object.entries(steps)) {
    try {
      result[key] = await run()
    } catch (error) {
      console.error(`[cron/orders] ${key} 실패`, error)
      result[key] = { error: error.message }
    }
  }
  return result
}
