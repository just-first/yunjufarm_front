'use client'

import { useEffect, useState } from 'react'
import {
  SHIPPING_RULES,
  addDays,
  closedDaysLabel,
  formatDay,
  getShippingSchedule,
  hourLabel,
  isSameDay,
  shippingFeeLabel,
  weekdayLabel,
} from '@/data/shipping.js'

// 날짜는 접속한 시각에 따라 달라지므로, 서버에서 만든 화면과 어긋나지 않게 화면이 뜬 뒤 계산합니다.
function useSchedule(rules) {
  const [schedule, setSchedule] = useState(null)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setSchedule(getShippingSchedule(new Date(), rules))
  }, [rules])
  return schedule
}

// 배송 일정. rules: 관리자 설정의 발송 요일·마감 시각 + 판매자 배송비 (productPage.js). 미리보기처럼 없으면 기본값
export default function ShippingSchedule({ rules = SHIPPING_RULES }) {
  const schedule = useSchedule(rules)
  const { cutoffHour, shipWeekdays } = rules
  const closedDays = closedDaysLabel(shipWeekdays)

  return (
    <div className="ship__card">
      {schedule ? (
        <>
          <p className="ship__headline">
            {schedule.canShipToday
              ? `오늘 ${hourLabel(cutoffHour)}까지 주문하면 오늘 발송돼요`
              : `지금 주문하면 ${formatDay(schedule.ship)}에 발송돼요`}
          </p>

          <ol className="ship__steps">
            <li>
              <span>주문</span>
              <strong>{formatDay(schedule.today)}</strong>
            </li>
            <li>
              <span>수확·선별 후 발송</span>
              <strong>{formatDay(schedule.ship)}</strong>
            </li>
            <li className="is-goal">
              <span>도착 예정</span>
              <strong>{formatDay(schedule.arrive)}</strong>
            </li>
          </ol>

          <ul className="ship__week" aria-label="앞으로 7일 발송 가능일">
            {Array.from({ length: 7 }, (_, i) => addDays(schedule.today, i)).map((d) => {
              const isShip = isSameDay(d, schedule.ship)
              const isArrive = isSameDay(d, schedule.arrive)
              const closed = !shipWeekdays.includes(d.getDay())
                return (
                <li
                  key={d.toISOString()}
                  className={`${closed ? 'is-closed' : ''} ${isShip ? 'is-ship' : ''} ${isArrive ? 'is-arrive' : ''}`}
                >
                  <span>{weekdayLabel(d)}</span>
                  <strong>{d.getDate()}</strong>
                  <small>{isShip ? '발송' : isArrive ? '도착' : closed ? '휴무' : ''}</small>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <p className="ship__headline ship__headline--loading">배송 일정을 계산하고 있어요…</p>
      )}

      <ul className="bullet ship__notes">
        <li>발송일 {hourLabel(cutoffHour)} 이전 주문은 당일, 이후 주문은 다음 발송일에 보내드립니다.</li>
        <li>
          {closedDays && `신선도를 위해 ${closedDays}에는 발송하지 않습니다. `}공휴일은 일정이 하루 이상 늦어질 수 있습니다.
        </li>
        <li>{shippingFeeLabel(rules)} · 제주·도서산간은 추가 배송비가 있어요.</li>
        <li>발송 후 문자로 송장번호를 보내드립니다.</li>
      </ul>
    </div>
  )
}

// 소비기한·보관. 도착 예정일 기준 날짜를 함께 보여 주려고 배송 일정을 같이 계산합니다.
// tip: 판매자가 적은 보관 팁(상품 storage). 보관 방식·온도 아래 한 줄로 둡니다.
export function ShelfLife({ detail, rules = SHIPPING_RULES, tip = '' }) {
  const schedule = useSchedule(rules)
  const bestBefore = schedule && detail.shelfLifeDays && addDays(schedule.arrive, detail.shelfLifeDays)

  return (
    <div className="ship__card ship__card--shelf">
      {detail.shelfLifeDays ? (
        <p className="ship__shelf">
          수령 후 <strong>{detail.storageType} {detail.shelfLifeDays}일</strong> 이내 섭취 권장
        </p>
      ) : (
        detail.consumeBy && (
          <p className="ship__shelf">
            소비기한 <strong>{detail.consumeBy}</strong>
          </p>
        )
      )}
      {bestBefore && (
        <p className="ship__date">
          {formatDay(schedule.arrive)} 도착 기준 <strong>{formatDay(bestBefore)}</strong>까지
        </p>
      )}
      <dl className="ship__storage">
        {detail.storageType && <div><dt>보관 방식</dt><dd>{detail.storageType}</dd></div>}
        {detail.storageTemp && <div><dt>적정 온도·방법</dt><dd>{detail.storageTemp}</dd></div>}
        {tip && <div><dt>보관 팁</dt><dd>{tip}</dd></div>}
      </dl>
      <p className="ship__caution">
        농산물은 수확일·보관 상태에 따라 신선도가 달라집니다. 받으신 날 상태를 확인하고 바로 보관해주세요.
      </p>
    </div>
  )
}
