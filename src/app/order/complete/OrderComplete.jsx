import Link from 'next/link'
import SurveyCard from '@/components/SurveyCard.jsx'
import { formatPrice } from '@/data/products.js'
import { trackingUrl } from '@/lib/shop/tracking.js'

const dueLabel = (iso) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

// 주문 상세 (서버가 읽은 DB 주문 — src/lib/shop/orderView.js 모양)
// guest: 비회원 주문. 주문번호와 비밀번호로 다시 조회하므로 주문번호를 적어 두라고 알려 줍니다.
export default function OrderComplete({ order, guest = false }) {
  const title =
    order.statusCode === 'pending' ? '주문이 접수됐어요' : order.statusCode === 'cancelled' ? '취소된 주문이에요' : '결제가 완료됐어요'
  return (
    <div className="mk">
      <div className="mk-wrap mk-shop mk-complete">
        <div className="mk-done" role="status">
          <span className="mk-done__check" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 5 5L20 7" />
            </svg>
          </span>
          <div className="mk-done__text">
            <strong>{title}</strong>
            <p>
              주문번호 <b>{order.id}</b> · {order.status}
            </p>
          </div>
        </div>

        {guest && (
          <p className="mk-form__hint" role="note">
            비회원 주문이에요. 주문번호 <b>{order.id}</b>와 주문할 때 정한 비밀번호로 [주문조회]에서 다시 볼 수 있어요.
          </p>
        )}

        {order.vbank && (
          <section className="mk-panel">
            <h2 className="mk-panel__title">입금 안내</h2>
            <dl className="mk-dl">
              <div>
                <dt>입금 금액</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
              <div>
                <dt>입금 계좌</dt>
                <dd>
                  {order.vbank.bank} {order.vbank.account}
                </dd>
              </div>
              <div>
                <dt>예금주</dt>
                <dd>{order.vbank.holder}</dd>
              </div>
              {order.vbank.dueDate && (
                <div>
                  <dt>입금 기한</dt>
                  <dd>{dueLabel(order.vbank.dueDate)}까지</dd>
                </div>
              )}
            </dl>
            <p className="mk-form__hint">기한 안에 입금이 확인되면 생산자가 상품을 준비해 보내드려요. 기한이 지나면 주문이 자동으로 취소돼요.</p>
          </section>
        )}

        <section className="mk-panel">
          <h2 className="mk-panel__title">주문 상품</h2>
          <ul className="mk-lines mk-lines--compact">
            {order.items.map((it) => (
              <li key={it.id}>
                <div className="mk-lines__info">
                  <strong>{it.name}</strong>
                  <span>
                    {it.farmer ?? '생산자'} · {it.option} · {it.qty}개
                  </span>
                </div>
                <strong className="mk-lines__total">{formatPrice(it.total)}</strong>
              </li>
            ))}
          </ul>
          <dl className="mk-dl">
            <div>
              <dt>상품 금액</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            <div>
              <dt>배송비</dt>
              <dd>{order.shipping === 0 ? '무료' : formatPrice(order.shipping)}</dd>
            </div>
            <div className="mk-summary__total">
              <dt>총 결제 금액</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
            {order.payment && (
              <div>
                <dt>결제 수단</dt>
                <dd>
                  {order.payment.easyPay ?? order.payment.method}
                  {order.payment.receiptUrl && (
                    <>
                      {' · '}
                      <a href={order.payment.receiptUrl} target="_blank" rel="noreferrer" className="mk-more">
                        영수증
                      </a>
                    </>
                  )}
                </dd>
              </div>
            )}
            {order.payment?.balance != null && order.payment.balance < order.total && (
              <div>
                <dt>환불된 금액</dt>
                <dd>{formatPrice(order.total - order.payment.balance)}</dd>
              </div>
            )}
          </dl>
          {order.shipments.length > 0 && (
            <dl className="mk-dl">
              {order.shipments.map((s) => (
                <div key={`${s.seller}-${s.trackingNo}`}>
                  <dt>송장 {s.seller && `(${s.seller})`}</dt>
                  <dd>
                    {s.carrier} {s.trackingNo}{' '}
                          {trackingUrl(s.carrier, s.trackingNo) && (
                            <a className="mk-track-link" href={trackingUrl(s.carrier, s.trackingNo)} target="_blank" rel="noreferrer">
                              배송 조회
                            </a>
                          )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section className="mk-panel">
          <h2 className="mk-panel__title">받는 분</h2>
          <dl className="mk-dl">
            <div>
              <dt>이름</dt>
              <dd>{order.receiver.name}</dd>
            </div>
            <div>
              <dt>연락처</dt>
              <dd>{order.receiver.phone}</dd>
            </div>
            <div>
              <dt>주소</dt>
              <dd>{order.receiver.address}</dd>
            </div>
            {order.receiver.memo && (
              <div>
                <dt>요청사항</dt>
                <dd>{order.receiver.memo}</dd>
              </div>
            )}
          </dl>
        </section>

        <SurveyCard />

        <div className="mk-complete__actions">
          <Link href={guest ? '/orders' : '/mypage#orders'} className="mk-btn mk-btn--outline">
            주문 내역 보기
          </Link>
          <Link href="/" className="mk-btn mk-btn--green">
            쇼핑 계속하기
          </Link>
        </div>
      </div>
    </div>
  )
}
