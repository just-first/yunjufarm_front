'use client'

import { useEffect, useState } from 'react'
import SellerBar from '../SellerBar.jsx'
import ShipExcel from './ShipExcel.jsx'
import { formatPrice } from '@/data/products.js'

// 판매자 센터 → 주문 확인.
// 새 주문을 확인(상품 준비 중)하고, 송장을 넣어 발송 처리합니다. 품절 등으로 못 보내면 판매 취소(손님 결제 환불).
// 반품·분쟁은 관리자가 처리합니다. (GET /api/seller/orders · PATCH /api/seller/orders/[id])
// 보낼 주문이 많으면 엑셀로 받아 송장을 적어 올려 한꺼번에 발송 처리합니다. (ShipExcel.jsx)

const TABS = [
  ['todo', '보낼 주문', (o) => o.status === 'paid' || o.status === 'preparing'],
  ['shipping', '배송 중', (o) => o.status === 'shipping'],
  ['done', '배송 완료', (o) => o.status === 'delivered' || o.status === 'confirmed'],
  ['claims', '반품·취소', (o) => ['refund_requested', 'disputed', 'cancelled'].includes(o.status)],
  ['all', '전체', () => true],
]
const DONE_STATUS = ['delivered', 'confirmed']
// 송장을 고칠 수 있는 상태. 택배 조회 연동 전이라 발송하면 바로 '배송 완료'가 됩니다.
const SENT = ['shipping', 'delivered']
const CARRIERS = ['CJ대한통운', '우체국택배', '한진택배', '롯데택배', '로젠택배', '경동택배']

async function patch(id, body) {
  const res = await fetch(`/api/seller/orders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '처리하지 못했어요.')
  return data
}

export default function SellerOrders() {
  const [orders, setOrders] = useState(null)
  const [failed, setFailed] = useState(false)
  const [tab, setTab] = useState('todo')
  const [openId, setOpenId] = useState(null)
  const [flash, setFlash] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/seller/orders')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => alive && setOrders(data.orders))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  const replace = (item, message) => {
    setOrders((list) => list.map((o) => (o.id === item.id ? item : o)))
    setFlash(message)
  }

  // 엑셀로 발송 처리한 주문들을 목록에 반영합니다.
  const replaceMany = (items, summary) => {
    const byId = new Map(items.map((i) => [i.id, i]))
    setOrders((list) => list.map((o) => byId.get(o.id) ?? o))
    setFlash(`엑셀로 ${summary.done}건을 발송 처리했어요.${summary.failed ? ` 실패 ${summary.failed}건은 아래 결과를 확인해 주세요.` : ''}`)
  }

  const filter = TABS.find(([id]) => id === tab)[2]
  const visible = (orders ?? []).filter(filter)

  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          <section className="mk-panel">
            <h1 className="mk-panel__title">주문 확인</h1>
            <p className="mk-shop__hint">
              결제 완료 주문 · 송장 입력 → [발송 처리]
            </p>
            {(orders ?? []).some((o) => o.lateDays > 0) && (
              <p className="mk-late-alert" role="alert">
                <strong>보낼 날짜가 지난 주문 {(orders ?? []).filter((o) => o.lateDays > 0).length}건</strong>
                <span>계속 보내지 않으면 주문이 취소되고 손님께 환불될 수 있어요</span>
              </p>
            )}
            {flash && (
              <p className="mk-seller-flash" role="status">
                {flash}
              </p>
            )}

            <div className="mk-tabs" role="tablist">
              {TABS.map(([id, label, fn]) => {
                const count = (orders ?? []).filter(fn).length
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    className="mk-tab"
                    onClick={() => {
                      setTab(id)
                      setOpenId(null)
                    }}
                  >
                    {label}
                    {orders && count > 0 && id !== 'all' && <span className="mk-tab__count">{count}</span>}
                  </button>
                )
              })}
            </div>

            <div className="mk-tabpanel">
              {failed ? (
                <p className="mk-empty">주문을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
              ) : !orders ? (
                <p className="mk-empty">불러오고 있어요…</p>
              ) : visible.length === 0 ? (
                <p className="mk-empty">{tab === 'todo' ? '지금 보낼 주문이 없어요.' : '해당하는 주문이 없어요.'}</p>
              ) : (
                <ul className="mk-inquiries">
                  {visible.map((o) => {
                    const open = openId === o.id
                    return (
                      <li key={o.id} className="mk-panel mk-inquiries__item">
                        <button
                          type="button"
                          className="mk-inquiries__row"
                          aria-expanded={open}
                          onClick={() => setOpenId(open ? null : o.id)}
                        >
                          <span className={`mk-inquiries__status ${DONE_STATUS.includes(o.status) ? 'is-done' : ''}`}>
                            {o.statusLabel}
                            {o.status === 'paid' && <small className="mk-inquiries__new">새 주문</small>}
                            {o.lateDays > 0 && <small className="mk-late-tag">{o.lateDays}일 지남</small>}
                            {o.lateDays === 0 && <small className="mk-late-tag mk-late-tag--today">오늘 마감</small>}
                          </span>
                          <span className="mk-inquiries__title">
                            <strong>{o.items.map((i) => `${i.name}${i.option ? ` ${i.option}` : ''} ×${i.qty}`).join(', ')}</strong>
                            <small>
                              {o.groupId} · {o.receiver.name || '-'} · {o.orderedAt} · {formatPrice(o.total)}
                              {o.shipBy && ` · 발송 기한 ${o.shipBy}`}
                            </small>
                          </span>
                        </button>
                        {open && <OrderDetail order={o} onDone={replace} />}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>

          {orders && (
            <ShipExcel toShipCount={orders.filter(TABS[0][2]).length} onShipped={replaceMany} />
          )}
        </div>
      </div>
    </div>
  )
}

function OrderDetail({ order: o, onDone }) {
  const [carrier, setCarrier] = useState(o.shipment?.carrier ?? CARRIERS[0])
  const [trackingNo, setTrackingNo] = useState(o.shipment?.trackingNo ?? '')
  const [reason, setReason] = useState('')
  const [canceling, setCanceling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [claimNote, setClaimNote] = useState(o.claim?.note ?? '')
  const [returnNo, setReturnNo] = useState(o.claim?.returnTrackingNo ?? '')
  const [returnCarrier, setReturnCarrier] = useState(o.claim?.returnCarrier || CARRIERS[0])

  const run = async (body) => {
    setBusy(true)
    setError('')
    try {
      const { item, message } = await patch(o.id, body)
      onDone(item, message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const toShip = o.status === 'paid' || o.status === 'preparing'

  return (
    <div className="mk-inquiries__detail">
      <dl className="mk-dl">
        {o.items.map((i) => (
          <div key={i.id}>
            <dt>
              {i.name}
              {i.option && ` · ${i.option}`} ×{i.qty}
            </dt>
            <dd>{formatPrice(i.price * i.qty)}</dd>
          </div>
        ))}
        <div>
          <dt>배송비</dt>
          <dd>{o.shippingFee ? formatPrice(o.shippingFee) : '무료'}</dd>
        </div>
        <div className="mk-summary__total">
          <dt>합계 ({o.method})</dt>
          <dd>{formatPrice(o.total)}</dd>
        </div>
        {o.refunded > 0 && (
          <div>
            <dt>환불된 금액</dt>
            <dd>−{formatPrice(o.refunded)}</dd>
          </div>
        )}
      </dl>

      {o.receiver.address && (
        <dl className="mk-dl">
          <div>
            <dt>받는 분</dt>
            <dd>
              {o.receiver.name} · {o.receiver.phone}
            </dd>
          </div>
          <div>
            <dt>주소</dt>
            <dd>{o.receiver.address}</dd>
          </div>
          {o.receiver.memo && (
            <div>
              <dt>배송 메모</dt>
              <dd>{o.receiver.memo}</dd>
            </div>
          )}
        </dl>
      )}

      {o.shipment && !toShip && (
        <p className="mk-shop__hint">
          송장 {o.shipment.carrier ?? ''} {o.shipment.trackingNo} · 발송 {o.shipment.shippedAt}
          {o.shipment.deliveredAt && ` · 도착 ${o.shipment.deliveredAt}`}
        </p>
      )}
      {o.claim && (
        <p className="mk-shop__hint">
          손님 반품 신청({o.claim.at}): {o.claim.reason} — 관리자가 확인한 뒤 처리해요.
        </p>
      )}
      {o.claim?.images?.length > 0 && (
        <div className="mk-claim-photos">
          {o.claim.images.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer">
              <img src={src} alt="반품 사진" />
            </a>
          ))}
        </div>
      )}
      {o.claim?.id && (
        <div className="mk-claim-seller mk-field">
          <strong>
            {o.claim.kind} 신청 의견
            {o.claim.decision && <small> · {o.claim.decision === 'agree' ? '동의함' : '거절함'}</small>}
          </strong>
          <textarea
            rows={2}
            value={claimNote}
            onChange={(e) => setClaimNote(e.target.value)}
            placeholder="거절할 때는 까닭을 적어 주세요"
            aria-label="반품 의견"
          />
          <div className="mk-claim__actions">
            <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" disabled={busy} onClick={() => run({ action: 'claim', decision: 'reject', note: claimNote })}>
              거절
            </button>
            <button type="button" className="mk-btn mk-btn--green mk-btn--sm" disabled={busy} onClick={() => run({ action: 'claim', decision: 'agree', note: claimNote })}>
              동의
            </button>
          </div>
          <span className="mk-field__label">회수 송장</span>
          <div className="mk-claim__actions">
            <select value={returnCarrier} onChange={(e) => setReturnCarrier(e.target.value)} aria-label="회수 택배사">
              {CARRIERS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input value={returnNo} onChange={(e) => setReturnNo(e.target.value)} placeholder="회수 송장번호" aria-label="회수 송장번호" />
            <button type="button" className="mk-btn mk-btn--dark mk-btn--sm" disabled={busy || !returnNo.trim()} onClick={() => run({ action: 'returnTracking', carrier: returnCarrier, trackingNo: returnNo })}>
              저장
            </button>
          </div>
          <span className="mk-field__hint">신선식품 상함은 회수 없이 사진만으로 처리할 수 있어요</span>
        </div>
      )}
      {o.status === 'disputed' && <p className="mk-shop__hint">분쟁 중인 주문이에요. 관리자가 연락드릴 수 있어요.</p>}
      {o.closeNote && <p className="mk-shop__hint">{o.closeNote}</p>}

      {(toShip || SENT.includes(o.status)) && (
        <div className="mk-field__pair">
          <div className="mk-field">
            <label htmlFor={`carrier-${o.id}`}>택배사</label>
            <input id={`carrier-${o.id}`} list="carriers" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            <datalist id="carriers">
              {CARRIERS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="mk-field">
            <label htmlFor={`tracking-${o.id}`}>송장번호</label>
            <input
              id={`tracking-${o.id}`}
              inputMode="numeric"
              value={trackingNo}
              onChange={(e) => setTrackingNo(e.target.value)}
              placeholder="숫자만 입력"
            />
          </div>
        </div>
      )}

      {canceling && (
        <div className="mk-field">
          <label htmlFor={`reason-${o.id}`}>취소 사유 (손님에게 보여요)</label>
          <input
            id={`reason-${o.id}`}
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="예: 기상 악화로 수확량이 부족해 보내 드릴 수 없어요."
          />
          <span className="mk-field__hint">취소하면 손님 결제가 바로 환불되고 재고가 되돌아가요. 되돌릴 수 없어요.</span>
        </div>
      )}

      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}

      <div className="mk-reviews__actions">
        {o.status === 'paid' && !canceling && (
          <button type="button" className="mk-btn mk-btn--outline" disabled={busy} onClick={() => run({ action: 'prepare' })}>
            주문 확인 (준비 중으로)
          </button>
        )}
        {toShip && !canceling && (
          <button
            type="button"
            className="mk-btn mk-btn--green"
            disabled={busy || !trackingNo.trim()}
            onClick={() => run({ action: 'ship', carrier, trackingNo })}
          >
            {busy ? '처리 중…' : '발송 처리'}
          </button>
        )}
        {SENT.includes(o.status) && (
          <button
            type="button"
            className="mk-btn mk-btn--outline"
            disabled={busy || !trackingNo.trim() || (trackingNo === o.shipment?.trackingNo && carrier === o.shipment?.carrier)}
            onClick={() => run({ action: 'tracking', carrier, trackingNo })}
          >
            송장 고치기
          </button>
        )}
        {toShip &&
          (canceling ? (
            <>
              <button type="button" className="mk-btn mk-btn--outline" disabled={busy} onClick={() => setCanceling(false)}>
                그만두기
              </button>
              <button
                type="button"
                className="mk-btn mk-btn--dark"
                disabled={busy || !reason.trim()}
                onClick={() => run({ action: 'cancel', reason })}
              >
                {busy ? '취소하는 중…' : '판매 취소하고 환불'}
              </button>
            </>
          ) : (
            <button type="button" className="mk-link-btn" onClick={() => setCanceling(true)}>
              보낼 수 없어요 (판매 취소)
            </button>
          ))}
      </div>
    </div>
  )
}
