// 판매자 발송 기한 계산과 알림 문구 (순수 함수 — DB·서버 없이 계산만 합니다).
// 판매자 알림(src/lib/seller/alerts.js)이 씁니다. 날짜는 모두 한국 시간(KST) 'YYYY-MM-DD'입니다.
//
// 발송 기한: 발송 요일의 마감 시각 전에 결제됐으면 그날, 아니면 그다음 발송 요일.
// (상품 상세의 '오늘 발송' 안내 src/data/shipping.js getShippingSchedule과 같은 규칙. 공휴일은 따지지 않습니다.)

import { hourLabel } from '../../data/shipping.js'

const DAY = 864e5
const KST = 9 * 3600e3
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

/** 시각 → KST의 날짜·시·요일 (서버 시간대와 상관없이) */
export function toKst(date) {
  const k = new Date(new Date(date).getTime() + KST)
  return { day: k.toISOString().slice(0, 10), hour: k.getUTCHours(), weekday: k.getUTCDay() }
}

const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay()
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY)

/** '2026-11-23' → '11월 23일(월)' */
export function dayLabel(day) {
  const [, m, d] = day.split('-').map(Number)
  return `${m}월 ${d}일(${WEEKDAYS[weekdayOf(day)]})`
}

/**
 * 발송 기한 (KST 날짜)
 * @param {string|Date} paidAt 결제 완료 시각
 * @param {{ shipWeekdays?: number[], cutoffHour?: number }} rules 판매자 규칙(없으면 사이트 기본값을 넣어 주세요)
 */
export function shipByDay(paidAt, { shipWeekdays, cutoffHour = 14 } = {}) {
  const days = shipWeekdays?.length ? shipWeekdays : EVERY_DAY
  const paid = toKst(paidAt)
  let day = days.includes(paid.weekday) && paid.hour < cutoffHour ? paid.day : addDays(paid.day, 1)
  for (let i = 0; i < 7 && !days.includes(weekdayOf(day)); i++) day = addDays(day, 1)
  return day
}

/**
 * 발송 기한과 지난 날수. 음수면 아직 여유가 있는 것입니다.
 * @returns {{ shipBy: string, lateDays: number }}
 */
export function shipLate(paidAt, rules, now = new Date()) {
  const shipBy = shipByDay(paidAt, rules)
  return { shipBy, lateDays: daysBetween(shipBy, toKst(now).day) }
}

/**
 * 아직 안 보낸 주문을 '오늘이 기한(ship_due)'과 '기한이 지남(ship_late)'으로 나눕니다. 여유 있는 주문은 빠집니다.
 * @param {{ id: string, sellerId: string, paidAt: string }[]} orders
 * @param {(sellerId: string) => { shipWeekdays?: number[], cutoffHour?: number }} rulesOf
 * @returns {{ id: string, sellerId: string, kind: 'ship_due' | 'ship_late', shipBy: string, lateDays: number }[]}
 */
export function classifyShipping(orders, rulesOf, now = new Date()) {
  const today = toKst(now).day
  const out = []
  for (const o of orders) {
    const shipBy = shipByDay(o.paidAt, rulesOf(o.sellerId))
    const lateDays = daysBetween(shipBy, today)
    if (lateDays === 0) out.push({ ...o, kind: 'ship_due', shipBy, lateDays })
    else if (lateDays > 0) out.push({ ...o, kind: 'ship_late', shipBy, lateDays })
  }
  return out
}

// ---------------------------------------------------------------------------
// 알림 주소 · 문구 (어르신도 알기 쉽게 짧게)
// ---------------------------------------------------------------------------

/** 알림을 눌렀을 때 갈 화면. 주문·문의 id를 넣어 두어 같은 건을 두 번 알리지 않는 데도 씁니다. */
export const orderLink = (orderId) => `/seller/orders?order=${orderId}`
export const inquiryLink = (inquiryId) => `/seller/inbox?inquiry=${inquiryId}`

/** [{ product_name, qty }] → '배 5kg 2개 외 1건' */
export function itemsLabel(items) {
  const list = items ?? []
  if (!list.length) return '주문 상품'
  const first = `${list[0].product_name}${list[0].qty > 1 ? ` ${list[0].qty}개` : ''}`
  return list.length > 1 ? `${first} 외 ${list.length - 1}건` : first
}

/** 새 주문 알림 */
export function newOrderText({ items, total, shipBy, cutoffHour }) {
  const what = itemsLabel(items)
  const when = `${dayLabel(shipBy)} ${hourLabel(cutoffHour)}까지 보내 주세요.`
  return {
    title: '새 주문이 들어왔어요',
    body: `${what} · ${when}`,
    subject: `[윤주농장] 새 주문이 들어왔어요 - ${what}`,
    lines: [
      '농부님, 새 주문이 들어왔어요.',
      `상품: ${what}`,
      ...(total ? [`금액: ${total.toLocaleString('ko-KR')}원`] : []),
      when,
      '아래 버튼을 눌러 받는 분 주소를 보고 보내신 뒤, 송장 번호를 넣어 주세요.',
    ],
    button: '주문 확인하러 가기',
  }
}

/** 발송 기한 알림 (주문 한 건, 사이트 알림용) */
export function shipAlertText({ kind, items, shipBy, cutoffHour }) {
  const what = itemsLabel(items)
  return kind === 'ship_due'
    ? { title: '오늘 보내야 할 주문이 있어요', body: `${what} · 오늘 ${hourLabel(cutoffHour)}까지 보내 주세요.` }
    : {
        title: '보낼 날짜가 지난 주문이 있어요',
        body: `${what} · ${dayLabel(shipBy)}까지 보내야 했어요. 지금 보내 주시거나, 못 보내시면 주문을 취소해 주세요.`,
      }
}

/** 발송 기한 알림 메일 (판매자 한 명에게 한 통으로 묶음) */
export function shipDigestText(alerts, cutoffHour) {
  const due = alerts.filter((a) => a.kind === 'ship_due')
  const late = alerts.filter((a) => a.kind === 'ship_late')
  const line = (a) => `· ${itemsLabel(a.items)} — ${dayLabel(a.shipBy)}까지`
  const title = late.length ? `보낼 날짜가 지난 주문이 ${late.length}건 있어요` : `오늘 보내야 할 주문이 ${due.length}건 있어요`
  return {
    title,
    subject: `[윤주농장] ${title}`,
    lines: [
      '농부님, 아직 보내지 않은 주문을 알려 드려요.',
      ...(late.length ? [`보낼 날짜가 지난 주문 ${late.length}건 — 지금 보내 주시거나, 못 보내시면 주문을 취소해 주세요.`, ...late.slice(0, 5).map(line)] : []),
      ...(due.length ? [`오늘 ${hourLabel(cutoffHour)}까지 보낼 주문 ${due.length}건`, ...due.slice(0, 5).map(line)] : []),
      ...(due.length > 5 || late.length > 5 ? ['나머지는 주문 확인 화면에서 볼 수 있어요.'] : []),
      '보내신 뒤에는 송장 번호를 꼭 넣어 주세요.',
    ],
    button: '주문 확인하러 가기',
  }
}

/** 새 문의 알림 */
export function newInquiryText({ productName, body }) {
  const text = String(body ?? '').replace(/\s+/g, ' ').trim()
  const short = text.length > 40 ? `${text.slice(0, 40)}…` : text
  return {
    title: '새 문의가 왔어요',
    body: `${productName ?? '상품'} · ${short}`,
    subject: `[윤주농장] 새 문의가 왔어요 - ${productName ?? '상품'}`,
    lines: [
      '농부님, 손님이 상품에 문의를 남겼어요.',
      `상품: ${productName ?? '-'}`,
      `문의: ${text.length > 200 ? `${text.slice(0, 200)}…` : text}`,
      '답을 달아 주시면 손님에게 바로 보여요.',
    ],
    button: '문의 답하러 가기',
  }
}
