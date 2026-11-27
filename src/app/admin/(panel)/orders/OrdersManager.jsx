'use client'

import { useState } from 'react'
import { matches, won } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  Flash,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'
import OrdersExport from './OrdersExport.jsx'

// 주문 데이터·처리: src/lib/admin/orders.js (실제 DB + 토스 취소 API)
const isDispute = (o) => o.status === 'refund_requested' || o.status === 'disputed'
const BEFORE_SHIPPING = ['pending', 'paid', 'preparing']

const tabsFor = (delayDays) => [
  ['all', '전체', () => true],
  ['action', '처리 필요', (o) => isDispute(o) || o.delayDays >= delayDays],
  ['before', '배송 전', (o) => BEFORE_SHIPPING.includes(o.status)],
  ['shipping', '배송 중·완료', (o) => ['shipping', 'delivered', 'confirmed'].includes(o.status)],
  ['closed', '취소·환불', (o) => o.status === 'cancelled' || o.refundedAmount > 0],
]

// 실패하면 서버가 보낸 이유를 담아 throw 합니다.
async function patch(id, body) {
  const res = await fetch(`/api/admin/orders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `처리하지 못했습니다. (${res.status})`)
  return data
}

export default function OrdersManager({ initialOrders, initialTab, delayAlertDays = 3, dbError }) {
  const TABS = tabsFor(delayAlertDays)
  const [orders, setOrders] = useState(initialOrders)
  const [tab, setTab] = useState(TABS.some(([v]) => v === initialTab) ? initialTab : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [memo, setMemo] = useState('')
  const [refund, setRefund] = useState('')
  const [points, setPoints] = useState('')
  const [tracking, setTracking] = useState('')
  const [carrier, setCarrier] = useState('CJ대한통운')
  const [flash, setFlash] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = orders.find((o) => o.id === openId)
  const filter = TABS.find(([v]) => v === tab)[2]
  const visible = orders.filter(filter).filter((o) => matches(o, query, ['id', 'memberName', 'sellerName', 'itemsLabel']))

  const openOrder = (o) => {
    setOpenId(o.id)
    setMemo('')
    setTracking('')
    setError('')
    setRefund(o.dispute ? String(o.dispute.requestedAmount) : '')
    setPoints('')
  }

  // 토스 취소 API까지 부르므로 끝날 때까지 버튼을 막습니다.
  const run = async (id, body) => {
    setSaving(true)
    setError('')
    try {
      const { item, message } = await patch(id, body)
      // 입금 전 가상계좌 취소는 같은 결제의 다른 판매자 주문도 바뀌므로 목록을 새로 읽습니다.
      if (body.action === 'cancel' && item.payment?.isVbank) {
        window.location.reload()
        return
      }
      setOrders((list) => list.map((o) => (o.id === id ? item : o)))
      setFlash(`${item.sellerName} · ${message}`)
      setOpenId(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const disputes = orders.filter(isDispute)
  const delayed = orders.filter((o) => o.delayDays >= delayAlertDays)

  return (
    <>
      <PageHead title="주문 관리" desc="전체 주문을 조회하고, 판매자 대신 발송·취소를 처리하거나 환불 분쟁을 중재합니다." />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>주문 데이터를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

      <StatRow
        stats={[
          { label: '전체 주문', value: `${orders.length}건` },
          { label: '환불·분쟁', value: `${disputes.length}건`, tone: disputes.length ? 'red' : undefined },
          {
            label: `${delayAlertDays}일 이상 미발송`,
            value: `${delayed.length}건`,
            tone: delayed.length ? 'orange' : undefined,
          },
          { label: '분쟁 요청 금액', value: won(disputes.reduce((sum, o) => sum + (o.dispute?.requestedAmount ?? 0), 0)) },
        ]}
      />

      <Flash message={flash} />

      <OrdersExport />

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={TABS.map(([value, label, fn]) => ({ value, label, count: orders.filter(fn).length }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="주문번호·구매자·판매자·상품 검색" />
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>주문번호</th>
                  <th>구매자</th>
                  <th>판매자</th>
                  <th>상품</th>
                  <th className="admin-table__num">금액</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.id} className="is-clickable" onClick={() => openOrder(o)}>
                    <td>
                      <strong>{o.groupId}</strong>
                      <span className="admin-table__sub">{o.orderedAt}</span>
                    </td>
                    <td>{o.memberName}</td>
                    <td>{o.sellerName}</td>
                    <td className="admin-table__wrap-cell">{o.itemsLabel}</td>
                    <td className="admin-table__num">
                      {won(o.total)}
                      {o.refundedAmount > 0 && (
                        <span className="admin-table__sub">환불 {won(o.refundedAmount)}</span>
                      )}
                    </td>
                    <td>
                      <span className="admin-btn-group">
                        <StatusBadge kind="order" value={o.status} />
                        {o.delayDays > 0 && <Badge tone="orange">{o.delayDays}일 미발송</Badge>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Drawer
        open={Boolean(open)}
        title={open && `${open.groupId} · ${open.sellerName}`}
        onClose={() => setOpenId(null)}
        footer={
          open && (
            <OrderActions
              order={open}
              memo={memo}
              refund={refund}
              points={points}
              tracking={tracking}
              carrier={carrier}
              saving={saving}
              onRun={run}
            />
          )
        }
      >
        {open && (
          <>
            <div className="admin-btn-group">
              <StatusBadge kind="order" value={open.status} />
              {open.delayDays > 0 && <Badge tone="orange">{open.delayDays}일 미발송</Badge>}
            </div>
            <DetailList
              rows={[
                ['주문일시', open.orderedAt],
                ['구매자', open.memberName],
                ['판매자', open.sellerName],
                ['상품', open.itemsLabel],
                ['상품 금액', won(open.amount)],
                ['배송비', open.shippingFee ? won(open.shippingFee) : '무료'],
                [
                  '결제',
                  open.payment ? (
                    <>
                      {open.payment.method} · <StatusBadge kind="payment" value={open.payment.status} />
                      {open.payment.receiptUrl && (
                        <>
                          {' '}
                          <a href={open.payment.receiptUrl} target="_blank" rel="noreferrer">
                            영수증
                          </a>
                        </>
                      )}
                    </>
                  ) : null,
                ],
                ['송장번호', open.trackingNo],
                ['환불 금액', open.refundedAmount != null ? won(open.refundedAmount) : null],
                ['관리자 처리', open.adminNote],
              ].filter(([, v]) => v != null)}
            />

            {open.dispute && (
              <>
                <h3>{isDispute(open) ? '환불·분쟁 내용' : '분쟁 기록'}</h3>
                <DetailList
                  rows={[
                    ['구분', open.dispute.kind ?? '반품'],
                    ['사유', open.dispute.reason],
                    ...(open.dispute.returnTracking ? [['회수 송장', open.dispute.returnTracking]] : []),
                    ['접수일', open.dispute.openedAt],
                    ['요청 금액', won(open.dispute.requestedAmount)],
                  ]}
                />
                <div className="admin-field">
                  <span>구매자 주장</span>
                  <p className="admin-quote">{open.dispute.buyerClaim}</p>
                </div>
                <div className="admin-field">
                  <span>판매자 주장</span>
                  <p className="admin-quote">{open.dispute.sellerClaim}</p>
                </div>
                {open.dispute.images?.length > 0 && (
                  <div className="admin-field">
                    <span>구매자 사진</span>
                    <div className="admin-claim-photos">
                      {open.dispute.images.map((src) => (
                        <a key={src} href={src} target="_blank" rel="noreferrer">
                          <img src={src} alt="반품 사진" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {isDispute(open) && (
              <>
                <label className="admin-field">
                  <span>부분 환불 금액 (원)</span>
                  <input
                    type="number"
                    className="admin-input"
                    min="1"
                    max={open.refundable}
                    value={refund}
                    onChange={(e) => setRefund(e.target.value)}
                  />
                  <small>
                    1원 이상, 환불 가능 금액 {won(open.refundable)} 이하로 입력하세요. 전액이면 주문이 취소로 닫힙니다.
                  </small>
                </label>
                <label className="admin-field">
                  <span>적립금 보상 (원)</span>
                  <input type="number" className="admin-input" min="1" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="예: 3000" />
                  <small>환불 대신 적립금으로 보상하고 신청을 닫습니다.</small>
                </label>
                <label className="admin-field">
                  <span>처리 메모</span>
                  <textarea
                    className="admin-input"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="환불을 거절할 때는 꼭 입력하세요. 구매자·판매자에게 안내됩니다."
                  />
                </label>
              </>
            )}

            {BEFORE_SHIPPING.includes(open.status) && (
              <>
                <h3>판매자 대리 처리</h3>
                {open.status !== 'pending' && (
                  <>
                    <label className="admin-field">
                      <span>택배사</span>
                      <input className="admin-input" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
                    </label>
                    <label className="admin-field">
                      <span>송장번호</span>
                      <input
                        className="admin-input"
                        value={tracking}
                        onChange={(e) => setTracking(e.target.value)}
                        placeholder="예: 682011934471"
                      />
                      <small>발송 처리할 때 입력하세요.</small>
                    </label>
                  </>
                )}
                <label className="admin-field">
                  <span>취소 사유</span>
                  <textarea
                    className="admin-input"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="주문을 취소할 때 입력하세요."
                  />
                  <small>
                    {open.status === 'pending'
                      ? '입금 전 가상계좌는 같은 결제의 다른 판매자 주문까지 모두 취소됩니다.'
                      : '이 판매자 몫(상품+배송비)만 토스에서 부분 취소하고 재고를 되돌립니다.'}
                  </small>
                </label>
              </>
            )}

            {error && (
              <p className="admin-mock" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Drawer>
    </>
  )
}

function OrderActions({ order, memo, refund, tracking, carrier, saving, onRun, points = '' }) {
  const note = memo.trim()

  if (isDispute(order)) {
    const amount = Number(refund)
    const refundValid = refund.trim() !== '' && Number.isInteger(amount) && amount > 0 && amount <= order.refundable
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={!note || saving}
          title={!note ? '거절 사유를 처리 메모에 입력하세요.' : undefined}
          onClick={() => onRun(order.id, { action: 'reject', note })}
        >
          환불 거절
        </button>
        <button
          type="button"
          className="admin-btn"
          disabled={!refundValid || saving}
          title={!refundValid ? '부분 환불 금액을 확인하세요.' : undefined}
          onClick={() => onRun(order.id, { action: 'refund', amount, note })}
        >
          입력 금액 환불
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={saving}
          onClick={() => onRun(order.id, { action: 'refund', amount: order.refundable, note })}
        >
          전액 환불 ({won(order.refundable)})
        </button>
        {Number(points) > 0 && (
          <button type="button" className="admin-btn" disabled={saving} onClick={() => onRun(order.id, { action: 'compensate', points: Number(points), note })}>
            적립금 {won(Number(points))} 보상
          </button>
        )}
        {order.dispute?.kind === '교환' && (
          <button type="button" className="admin-btn" disabled={saving} onClick={() => onRun(order.id, { action: 'exchangeDone', note })}>
            교환 완료
          </button>
        )}
      </>
    )
  }

  if (BEFORE_SHIPPING.includes(order.status)) {
    const trackingNo = tracking.trim()
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={!note || saving}
          title={!note ? '취소 사유를 입력하세요.' : undefined}
          onClick={() => onRun(order.id, { action: 'cancel', reason: note })}
        >
          주문 취소·환불
        </button>
        {order.status !== 'pending' && (
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            disabled={!trackingNo || saving}
            title={!trackingNo ? '송장번호를 입력하세요.' : undefined}
            onClick={() => onRun(order.id, { action: 'ship', carrier: carrier.trim(), trackingNo })}
          >
            발송 처리
          </button>
        )}
      </>
    )
  }

  if (order.status === 'shipping') {
    return (
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={saving}
        onClick={() => onRun(order.id, { action: 'deliver' })}
      >
        배송 완료 처리
      </button>
    )
  }

  return null
}
