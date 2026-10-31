import { formatPrice } from '@/data/products.js'
import { SHIPPING_RULES, formatDay, getShippingSchedule } from '@/data/shipping.js'

const STEPS = ['주문 접수', '결제 확인', '배송 중', '배송 완료']

// 주문 상태 → 진행 단계 (0부터)
const STEP_OF = { '입금 대기': 0, '결제 완료': 1, '배송 중': 2, '배송 완료': 3 }

const { cutoffHour, shipWeekdays, transitDays, fee, freeOver } = SHIPPING_RULES
const DAY = '일월화수목금토'
const shipDaysLabel = `${DAY[shipWeekdays[0]]}~${DAY[shipWeekdays.at(-1)]}` // 예: 월~목

// 마이페이지 '배송 조회' 탭. now는 화면이 뜬 뒤의 현재 시각입니다.
export default function DeliveryList({ orders, now, empty }) {
  return (
    <>
      <section className="mk-panel mk-ship-guide" aria-label="배송 안내">
        <h3>배송 안내</h3>
        <ul>
          <li>
            {shipDaysLabel}요일 오후 {cutoffHour - 12}시 전에 결제가 확인되면 그날 발송하고, 이후는 다음 발송일에 보내요.
          </li>
          <li>발송 후 보통 {transitDays}일 뒤 도착해요. (공휴일·택배사 사정에 따라 늦어질 수 있어요)</li>
          <li>
            생산자마다 따로 보내요. 생산자별 배송비 {formatPrice(fee)}, {formatPrice(freeOver)} 이상이면 무료예요.
          </li>
        </ul>
      </section>

      {orders.length === 0 ? (
        empty
      ) : (
        <ul className="mk-orders">
          {orders.map((o) => {
            const step = STEP_OF[o.status] ?? 0
            // 아직 입금 전이면 '지금 입금이 확인된다면'을 기준으로 예상 날짜를 보여줍니다.
            const schedule = getShippingSchedule(step === 0 ? now : new Date(o.paidAt ?? o.createdAt))
            const sellers = [...new Set(o.items.map((it) => it.farmer).filter(Boolean))]
            return (
              <li key={o.id} className="mk-panel">
                <div className="mk-orders__head">
                  <span>{o.id}</span>
                  <span className="mk-pill mk-pill--tint">{o.status}</span>
                </div>
                <strong>
                  {o.items[0].name}
                  {o.items.length > 1 && ` 외 ${o.items.length - 1}건`}
                </strong>

                <ol className="mk-track" aria-label="배송 진행 단계">
                  {STEPS.map((label, i) => (
                    <li key={label} className={i < step ? 'is-done' : i === step ? 'is-now' : ''} aria-current={i === step ? 'step' : undefined}>
                      <span className="mk-track__dot" aria-hidden="true" />
                      {label}
                    </li>
                  ))}
                </ol>

                {step < 3 && (
                  <dl className="mk-dl">
                    <div>
                      <dt>{step === 0 ? '입금 확인 시 발송' : '발송 예정'}</dt>
                      <dd>{formatDay(schedule.ship)}</dd>
                    </div>
                    <div>
                      <dt>도착 예정</dt>
                      <dd>
                        <strong>{formatDay(schedule.arrive)}</strong>
                      </dd>
                    </div>
                    {sellers.length > 1 && (
                      <div>
                        <dt>보내는 곳</dt>
                        <dd>
                          {sellers.join(', ')} ({sellers.length}곳에서 따로 발송)
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
                {step === 0 && (
                  <p className="mk-form__hint">입금이 확인되어야 발송이 시작돼요. 입금이 늦어지면 날짜도 뒤로 밀려요.</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
