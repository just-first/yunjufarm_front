import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { fetchAll } from '@/lib/db/fetchAll.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import { dayLabel, itemsLabel, shipLate } from '@/lib/seller/shipDeadline.js'
import { adminOrderAction } from '@/lib/admin/orders.js'

// 발송 지연 관리: 결제했는데 아직 보내지 않은 주문을 발송 기한 기준으로 모읍니다.
// 판매자 알림(사이트·메일)은 src/lib/seller/alerts.js remindShipping이 이미 보냅니다. 여기서는
//   1) 관리자 화면(/admin/late-orders)에 '오늘 마감'·'기한 지남' 목록을 보여 주고
//   2) AUTO_CANCEL_LATE_DAYS가 정해져 있을 때만, 기한이 그 날수 이상 지난 주문을 자동으로 취소·환불합니다.
//      값이 없으면(기본) 자동 취소는 하지 않고 대상 수만 셉니다. 실제 돈이 나가는 일이라 운영자가 켜야 합니다.

const DAY = 864e5

/** 자동 취소 기준 날수. 비어 있거나 1보다 작으면 꺼짐(null) */
export function autoCancelDays() {
  const n = Number.parseInt(process.env.AUTO_CANCEL_LATE_DAYS ?? '', 10)
  return Number.isFinite(n) && n >= 1 ? n : null
}

const paidAtOf = (o) =>
  (o.order_groups?.payments ?? [])
    .filter((p) => ['paid', 'partial_cancelled'].includes(p.status) && p.paid_at)
    .map((p) => p.paid_at)
    .sort()
    .at(-1) ?? o.created_at

/** 판매자 id → 발송 규칙 */
async function rulesBySeller(ids) {
  const unique = [...new Set(ids.filter(Boolean))]
  const [rows, defaults] = await Promise.all([
    unique.length
      ? db().from('seller_profiles').select('user_id, shop_name, ship_weekdays, ship_cutoff_hour').in('user_id', unique).then(must)
      : [],
    getShippingDefaults(),
  ])
  const byId = new Map(rows.map((r) => [r.user_id, r]))
  return (id) => {
    const r = byId.get(id)
    return {
      shopName: r?.shop_name ?? '판매자',
      shipWeekdays: r?.ship_weekdays?.length ? r.ship_weekdays : defaults.shipWeekdays,
      cutoffHour: r?.ship_cutoff_hour ?? defaults.cutoffHour,
    }
  }
}

/**
 * 오늘이 발송 기한이거나 기한이 지난 주문 (최근 30일). 많이 늦은 순서.
 * @returns {Promise<{ id: string, sellerId: string, shopName: string, items: string, total: number, paidAt: string, shipBy: string, shipByLabel: string, lateDays: number }[]>}
 */
export async function listLateOrders(now = new Date()) {
  const rows = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, seller_id, created_at, amount, shipping_fee, order_items(product_name, qty), order_groups!inner(payments(status, paid_at))')
      .in('status', ['paid', 'preparing'])
      .gt('created_at', new Date(now.getTime() - 30 * DAY).toISOString())
      .order('id'),
  )
  const rulesOf = await rulesBySeller(rows.map((o) => o.seller_id))
  return rows
    .map((o) => {
      const rules = rulesOf(o.seller_id)
      const paidAt = paidAtOf(o)
      const { shipBy, lateDays } = shipLate(paidAt, rules, now)
      return {
        id: o.id,
        sellerId: o.seller_id,
        shopName: rules.shopName,
        items: itemsLabel(o.order_items),
        total: (o.amount ?? 0) + (o.shipping_fee ?? 0),
        paidAt: new Date(paidAt).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16),
        shipBy,
        shipByLabel: dayLabel(shipBy),
        lateDays,
      }
    })
    .filter((o) => o.lateDays >= 0)
    .sort((a, b) => b.lateDays - a.lateDays)
}

/** 발송 지연 숫자 (대시보드·화면 위 요약) */
export function summarizeLate(list, days = autoCancelDays()) {
  return {
    dueToday: list.filter((o) => o.lateDays === 0).length,
    late: list.filter((o) => o.lateDays > 0).length,
    autoCancelTargets: days ? list.filter((o) => o.lateDays >= days).length : 0,
  }
}

/**
 * 예약 작업(/api/cron/orders)용: 기한이 AUTO_CANCEL_LATE_DAYS일 이상 지난 주문을 취소·전액 환불합니다.
 * 꺼져 있으면 아무것도 바꾸지 않고 { off: true }만 돌려줍니다.
 */
export async function autoCancelLateOrders(now = new Date()) {
  const days = autoCancelDays()
  if (!days) return { off: true }
  const targets = (await listLateOrders(now)).filter((o) => o.lateDays >= days)
  let cancelled = 0
  const failed = []
  for (const o of targets) {
    const result = await adminOrderAction(o.id, { action: 'cancel', reason: `발송 기한 ${o.lateDays}일 지남 · 자동 취소` }, null)
    if (result.error) failed.push({ id: o.id, error: result.error })
    else cancelled++
  }
  return { days, targets: targets.length, cancelled, failed }
}
