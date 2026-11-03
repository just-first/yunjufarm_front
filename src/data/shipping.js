// 배송 일정 계산 규칙입니다. 실제 출고 규칙이 정해지면 값만 바꿔주세요. (예시 값)
// 공휴일·택배사 휴무는 반영하지 않습니다.
export const SHIPPING_RULES = {
  cutoffHour: 14, // 이 시각 전 주문은 당일 발송
  shipWeekdays: [1, 2, 3, 4], // 월~목만 발송 (금요일 발송분이 주말에 택배 창고에 머무는 것을 막기 위해)
  transitDays: 1, // 발송 후 도착까지 걸리는 날
  fee: 3500,
  freeOver: 50000,
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

export const addDays = (d, n) => {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export const isSameDay = (a, b) => a.toDateString() === b.toDateString()

export const formatDay = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일(${WEEKDAYS[d.getDay()]})`

export const weekdayLabel = (d) => WEEKDAYS[d.getDay()]

// now 기준 발송일·도착 예정일을 계산합니다.
export function getShippingSchedule(now, rules = SHIPPING_RULES) {
  const today = startOfDay(now)
  const canShipToday = rules.shipWeekdays.includes(today.getDay()) && now.getHours() < rules.cutoffHour

  let ship = canShipToday ? today : addDays(today, 1)
  while (!rules.shipWeekdays.includes(ship.getDay())) ship = addDays(ship, 1)

  return {
    today,
    canShipToday,
    ship,
    arrive: addDays(ship, rules.transitDays),
  }
}

// ── 안내 문구 ──
// 관리자 설정(발송 요일·마감 시각)과 판매자 배송비가 바뀌어도 화면·상추봇 문구가 따라가도록 값에서 만듭니다.

/** 14 → '오후 2시', 9 → '오전 9시' */
export const hourLabel = (h) => (h < 12 ? `오전 ${h}시` : h === 12 ? '낮 12시' : `오후 ${h - 12}시`)

/** [1, 2, 3, 4] → '월·화·수·목' */
export const weekdaysLabel = (days) =>
  [...days]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) // 월요일부터
    .map((d) => WEEKDAYS[d])
    .join('·')

/** 발송하지 않는 요일. [1, 2, 3, 4] → '금·토·일', 매일 발송이면 '' */
export const closedDaysLabel = (days) => weekdaysLabel([0, 1, 2, 3, 4, 5, 6].filter((d) => !days.includes(d)))

/** 배송비 안내. 무료배송 기준이 없으면(null) 무료 조건을 말하지 않습니다. */
export const shippingFeeLabel = ({ fee, freeOver }) => {
  const won = (n) => `${n.toLocaleString('ko-KR')}원`
  if (fee === 0) return '배송비 무료'
  return freeOver == null ? `배송비 ${won(fee)}` : `배송비 ${won(fee)} · ${won(freeOver)} 이상 무료`
}
