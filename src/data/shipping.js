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
