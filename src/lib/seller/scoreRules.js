import 'server-only'
import { getShippingSchedule } from '@/data/shipping.js'
import { SOLD_STATUSES } from '@/lib/shop/soldStatus.js'

// 판매자 운영 점수 — 계산만 합니다(DB를 읽지 않음). 읽어 오는 쪽은 src/lib/seller/score.js
//
// 관리자가 판매자를 살펴볼 때 참고하는 숫자입니다. 이 점수로 판매를 막거나 노출을 줄이는 등
// 자동 불이익은 주지 않습니다. 판단은 관리자가 합니다.
//
// 지표 (최근 SCORE_DAYS일 동안 들어온 주문·문의)
// - 발송 지연률: 발송 기한을 넘겨 보낸 주문 + 기한이 지났는데 아직 안 보낸 주문 / 기한이 지난(또는 보낸) 주문
//   발송 기한 = 결제 시각 기준 '발송일'(판매자 발송 요일·마감 시각, 없으면 사이트 설정)의 끝(한국 시간 밤 12시).
//   손님 화면의 발송 예정일과 같은 계산(src/data/shipping.js getShippingSchedule)을 씁니다.
// - 문의 응답: 판매자 앞으로 온 상품 문의(scope 'seller')의 첫 답변까지 걸린 시간 중앙값, 아직 답이 없는 문의 수
// - 취소·환불률: 판매자 취소·관리자 취소·반품(환불)·분쟁이 하나라도 있는 주문 / 주문 수
//   손님이 결제 직후 스스로 취소한 것은 판매자 운영과 상관없어 뺍니다. 거절된 신청도 뺍니다.
// - 주문 수: 결제된 주문 수. MIN_ORDERS보다 적으면 '주문이 적어 참고용'으로 표시합니다.

/** 최근 며칠을 볼지 */
export const SCORE_DAYS = 90

/**
 * 주문이 이보다 적으면 '참고용'.
 * 10건 미만이면 1건이 비율을 10%p 넘게 움직여 등급이 쉽게 뒤집히기 때문입니다.
 */
export const MIN_ORDERS = 10

/**
 * 문의는 이 시간 안에 첫 답변을 기대합니다.
 * 기존 기준 SELLER_REPLY_LIMIT_HOURS(24시간, docs/db-schema.md 문의 절 · src/lib/admin/mock/data.js)와 같습니다.
 */
export const REPLY_LIMIT_HOURS = 24

/**
 * 등급 기준값 — 여기만 고치면 관리자·판매자 화면이 같이 바뀝니다.
 * good 이하 = 좋음, ok 이하 = 보통, 넘으면 = 살펴보기
 *
 * 외부 쇼핑몰의 공식 기준을 옮긴 값이 아니라 우리 팀이 정한 시작값입니다. 실제 주문이 쌓이면 다시 맞춥니다.
 * - lateRate(%): 농산물은 수확·날씨로 하루 늦는 일이 있어 0%를 기대하지 않습니다.
 *   20건 중 1건(5%)까지는 좋음, 7건 중 1건(약 15%)을 넘으면 살펴보기.
 * - replyHours(시간, 첫 답변 중앙값): 24시간 = REPLY_LIMIT_HOURS,
 *   48시간 = 관리자 설정 '미답변 알림' 기본값 2일(site_settings.unanswered_alert_days).
 * - overdueInquiries(건): REPLY_LIMIT_HOURS가 지났는데 답이 없는 문의. 0건 좋음, 2건까지 보통.
 * - claimRate(%): 취소·환불·분쟁이 있는 주문 비율. 30건 중 1건(약 3%)까지 좋음, 12건 중 1건(약 8%)을 넘으면 살펴보기.
 */
export const GRADE_RULES = {
  lateRate: { good: 5, ok: 15 },
  replyHours: { good: 24, ok: 48 },
  overdueInquiries: { good: 0, ok: 2 },
  claimRate: { good: 3, ok: 8 },
}

export const GRADE_LABEL = { good: '좋음', ok: '보통', watch: '살펴보기', none: '기록 없음' }

const HOUR = 3_600_000
const DAY = 86_400_000
const KST = 9 * HOUR
const ORDER_RANK = { good: 0, ok: 1, watch: 2 }
const WAITING = ['paid', 'preparing']

/** 값이 기준의 good 이하면 good, ok 이하면 ok, 넘으면 watch. 값이 없으면 null */
const gradeOf = (value, rule) => (value == null ? null : value <= rule.good ? 'good' : value <= rule.ok ? 'ok' : 'watch')
/** 가장 나쁜 등급. 모두 null이면 null */
const worst = (...grades) => grades.filter(Boolean).sort((a, b) => ORDER_RANK[b] - ORDER_RANK[a])[0] ?? null
/** 0.1% 단위 비율. 분모가 0이면 null */
const rate = (n, total) => (total ? Math.round((n / total) * 1000) / 10 : null)
const time = (iso) => (iso ? new Date(iso).getTime() : null)
const earliest = (list) => list.filter((t) => t != null).sort((a, b) => a - b)[0] ?? null

function median(list) {
  if (!list.length) return null
  const s = [...list].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/**
 * 판매자의 발송 규칙: 판매자가 정한 발송 요일·마감 시각, 비어 있으면 사이트 기본값
 * @param {{shipWeekdays: number[], cutoffHour: number}} defaults getShippingDefaults() 결과
 * @param {{ship_weekdays?: number[]|null, ship_cutoff_hour?: number|null}} [seller] seller_profiles 행
 */
export function sellerShipRules(defaults, seller) {
  return {
    ...defaults,
    cutoffHour: seller?.ship_cutoff_hour ?? defaults.cutoffHour,
    shipWeekdays: seller?.ship_weekdays?.length ? seller.ship_weekdays : defaults.shipWeekdays,
  }
}

/**
 * 결제 시각 → 발송 기한(ms). 발송일 다음 날 0시(한국 시간)이고, 이 시각 전에 보내면 기한 안입니다.
 * getShippingSchedule은 Date의 '로컬' 요일·시각으로 계산하므로, 서버 시간대와 상관없이 한국 시간으로
 * 계산되도록 한국 시각의 연·월·일·시·분을 그대로 담은 로컬 Date를 만들어 넘깁니다.
 */
export function shipDeadline(paidAt, rules) {
  const k = new Date(time(paidAt) + KST) // UTC 값 = 한국 시각
  const local = new Date(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), k.getUTCHours(), k.getUTCMinutes())
  const { ship } = getShippingSchedule(local, rules)
  return Date.UTC(ship.getFullYear(), ship.getMonth(), ship.getDate() + 1) - KST
}

/**
 * 주문 한 건의 결제 시각(ms). 결제 기록이 없으면 판매로 세는 상태일 때만 주문 시각을 씁니다.
 * 결제 전에 끝난 주문(입금 안 한 가상계좌 등)은 null → 점수에서 뺍니다.
 */
function paidTime(o) {
  const paid = earliest((o.order_groups?.payments ?? []).map((p) => time(p.paid_at)))
  if (paid != null) return paid
  return SOLD_STATUSES.includes(o.status) ? time(o.order_groups?.ordered_at ?? o.created_at) : null
}

/**
 * 판매자 한 명의 운영 점수.
 *
 * @param {object} input
 * @param {object[]} input.orderRows orders 행 (최근 기간, pending 제외)
 *   { status, created_at, shipments: [{shipped_at}], refunds: [{kind, status, requested_by}], disputes: [{id}],
 *     order_groups: { buyer_id, ordered_at, payments: [{paid_at}] } }
 * @param {object[]} input.inquiryRows inquiries 행 (scope 'seller', 최근 기간)
 *   { created_at, inquiry_messages: [{author_role, created_at}] }
 * @param {{shipWeekdays: number[], cutoffHour: number}} input.rules sellerShipRules() 결과
 * @param {Date|number} [input.now]
 */
export function scoreSeller({ orderRows = [], inquiryRows = [], rules, now = Date.now() }) {
  const nowMs = time(now)

  // ---- 주문 수 · 발송 지연 · 취소·환불 ----
  let orderCount = 0
  let judged = 0
  let lateShipped = 0
  let lateWaiting = 0
  const claim = { cancel: 0, refund: 0, dispute: 0, orders: 0 }

  for (const o of orderRows) {
    const paidAt = paidTime(o)
    if (paidAt == null) continue
    orderCount += 1

    const deadline = shipDeadline(paidAt, rules)
    const shippedAt = earliest((o.shipments ?? []).map((s) => time(s.shipped_at)))
    if (shippedAt != null) {
      judged += 1
      if (shippedAt >= deadline) lateShipped += 1
    } else if (WAITING.includes(o.status) && nowMs >= deadline) {
      // 기한이 지났는데 아직 안 보냄 → 늦은 것으로 셉니다. 기한 전이면 아직 판단하지 않습니다.
      judged += 1
      lateWaiting += 1
    }
    // 보내지 않고 취소·반품된 주문은 발송 지연에서 빼고 취소·환불에서 셉니다.

    const live = (o.refunds ?? []).filter((r) => r.status !== 'rejected')
    const buyerId = o.order_groups?.buyer_id ?? null
    const cancel = live.some((r) => r.kind === 'cancel' && (r.requested_by ?? null) !== buyerId)
    const refund = live.some((r) => r.kind === 'refund')
    const dispute = (o.disputes ?? []).length > 0
    if (cancel) claim.cancel += 1
    if (refund) claim.refund += 1
    if (dispute) claim.dispute += 1
    if (cancel || refund || dispute) claim.orders += 1
  }

  // ---- 문의 응답 ----
  const waits = []
  let unanswered = 0
  let overdue = 0
  for (const q of inquiryRows) {
    const asked = time(q.created_at)
    const first = earliest((q.inquiry_messages ?? []).filter((m) => m.author_role !== 'buyer').map((m) => time(m.created_at)))
    if (first != null) waits.push(Math.max(0, first - asked) / HOUR)
    else {
      unanswered += 1
      if (nowMs - asked >= REPLY_LIMIT_HOURS * HOUR) overdue += 1
    }
  }
  const medianHours = median(waits)

  const ship = { judged, late: lateShipped + lateWaiting, lateWaiting, rate: rate(lateShipped + lateWaiting, judged) }
  const reply = {
    total: inquiryRows.length,
    answered: waits.length,
    medianHours: medianHours == null ? null : Math.round(medianHours * 10) / 10,
    unanswered,
    overdue,
  }
  const claims = { ...claim, rate: rate(claim.orders, orderCount) }

  const grades = {
    ship: gradeOf(ship.rate, GRADE_RULES.lateRate),
    reply: reply.total ? worst(gradeOf(medianHours, GRADE_RULES.replyHours), gradeOf(overdue, GRADE_RULES.overdueInquiries)) : null,
    claim: gradeOf(claims.rate, GRADE_RULES.claimRate),
  }
  const grade = worst(grades.ship, grades.reply, grades.claim) ?? 'none'

  return {
    orderCount,
    smallSample: orderCount < MIN_ORDERS,
    ship,
    reply,
    claim: claims,
    grades,
    grade,
    gradeLabel: GRADE_LABEL[grade],
    text: describe({ orderCount, ship, reply, claims }),
  }
}

/** 시간 → '3시간', '1.5일', '1시간 안' */
export function hoursLabel(h) {
  if (h == null) return '-'
  if (h < 1) return '1시간 안'
  if (h < 48) return `${Math.round(h)}시간`
  return `${Math.round((h / 24) * 10) / 10}일`
}

// 화면에 그대로 쓰는 문구 (관리자·판매자 공용)
function describe({ orderCount, ship, reply, claims }) {
  return {
    orders: `${orderCount.toLocaleString('ko-KR')}건${orderCount < MIN_ORDERS ? ' · 주문이 적어 참고용' : ''}`,
    ship:
      ship.rate == null
        ? '판단할 주문 없음'
        : `${ship.rate}% (${ship.judged}건 중 ${ship.late}건${ship.lateWaiting ? `, 아직 안 보낸 ${ship.lateWaiting}건 포함` : ''})`,
    reply: reply.total
      ? `첫 답변 ${reply.answered ? `중앙값 ${hoursLabel(reply.medianHours)}` : '없음'} · 답 안 한 문의 ${reply.unanswered}건` +
        (reply.overdue ? ` (${REPLY_LIMIT_HOURS}시간 넘김 ${reply.overdue}건)` : '')
      : '받은 문의 없음',
    claim:
      claims.rate == null
        ? '-'
        : `${claims.rate}% (취소 ${claims.cancel} · 반품·환불 ${claims.refund} · 분쟁 ${claims.dispute}건)`,
  }
}

/** 최근 기간 시작 시각 (ISO) */
export const scoreSince = (now = Date.now(), days = SCORE_DAYS) => new Date(time(now) - days * DAY).toISOString()
