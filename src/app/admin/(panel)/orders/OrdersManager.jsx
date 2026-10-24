'use client'

import { useState } from 'react'
import { matches, won } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  Flash,
  MockNotice,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'

// 미발송 며칠부터 "처리 필요"로 볼지
const DELAY_ALERT_DAYS = 3

const isDispute = (o) => o.status === 'refund_requested' || o.status === 'disputed'
const needsAction = (o) => isDispute(o) || (o.delayDays ?? 0) >= DELAY_ALERT_DAYS

const TABS = [
  ['all', '전체', () => true],
  ['action', '처리 필요', needsAction],
  ['before', '배송 전', (o) => o.status === 'paid' || o.status === 'preparing'],
  ['shipping', '배송 중·완료', (o) => ['shipping', 'delivered', 'confirmed'].includes(o.status)],
  ['closed', '취소·환불', (o) => o.status === 'refunded' || o.status === 'cancelled'],
]

export default function OrdersManager({ initialOrders, initialTab }) {
  const [orders, setOrders] = useState(initialOrders)
  const [tab, setTab] = useState(TABS.some(([v]) => v === initialTab) ? initialTab : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [memo, setMemo] = useState('')
  const [refund, setRefund] = useState('')
  const [tracking, setTracking] = useState('')
  const [flash, setFlash] = useState('')

  const open = orders.find((o) => o.id === openId)
  const filter = TABS.find(([v]) => v === tab)[2]
  const visible = orders.filter(filter).filter((o) => matches(o, query, ['id', 'memberName', 'sellerName', 'itemsLabel']))

  const openOrder = (o) => {
    setOpenId(o.id)
    setMemo('')
    setTracking('')
    setRefund(o.dispute ? String(o.dispute.requestedAmount) : '')
  }

  const update = (id, patch, message) => {
    setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)))
    setFlash(message)
    setOpenId(null)
  }

  const disputes = orders.filter(isDispute)
  const delayed = orders.filter((o) => (o.delayDays ?? 0) >= DELAY_ALERT_DAYS)

  return (
    <>
      <PageHead title="주문 관리" desc="전체 주문을 조회하고, 판매자 대신 발송·취소를 처리하거나 환불 분쟁을 중재합니다." />
      <MockNotice />

      <StatRow
        stats={[
          { label: '전체 주문', value: `${orders.length}건` },
          { label: '환불·분쟁', value: `${disputes.length}건`, tone: disputes.length ? 'red' : undefined },
          {
            label: `${DELAY_ALERT_DAYS}일 이상 미발송`,
            value: `${delayed.length}건`,
            tone: delayed.length ? 'orange' : undefined,
          },
          { label: '분쟁 요청 금액', value: won(disputes.reduce((sum, o) => sum + o.dispute.requestedAmount, 0)) },
        ]}
      />

      <Flash message={flash} />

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
                      <strong>{o.id}</strong>
                      <span className="admin-table__sub">{o.orderedAt}</span>
                    </td>
                    <td>{o.memberName}</td>
                    <td>{o.sellerName}</td>
                    <td className="admin-table__wrap-cell">{o.itemsLabel}</td>
                    <td className="admin-table__num">
                      {won(o.amount)}
                      {o.refundedAmount != null && o.refundedAmount !== o.amount && (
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
        title={open?.id}
        onClose={() => setOpenId(null)}
        footer={
          open && (
            <OrderActions order={open} memo={memo} refund={refund} tracking={tracking} onUpdate={update} />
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
                ['결제 금액', won(open.amount)],
                ['배송비', open.shippingFee ? won(open.shippingFee) : '무료'],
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
                    ['사유', open.dispute.reason],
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
                    max={open.amount}
                    value={refund}
                    onChange={(e) => setRefund(e.target.value)}
                  />
                  <small>1원 이상, 결제 금액 {won(open.amount)} 이하로 입력하세요.</small>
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

            {(open.status === 'paid' || open.status === 'preparing') && (
              <>
                <h3>판매자 대리 처리</h3>
                <label className="admin-field">
                  <span>송장번호</span>
                  <input
                    className="admin-input"
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    placeholder="예: CJ 6820-1193-4471"
                  />
                  <small>발송 처리할 때 입력하세요.</small>
                </label>
                <label className="admin-field">
                  <span>취소 사유</span>
                  <textarea
                    className="admin-input"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="주문을 취소할 때 입력하세요."
                  />
                </label>
              </>
            )}
          </>
        )}
      </Drawer>
    </>
  )
}

function OrderActions({ order, memo, refund, tracking, onUpdate }) {
  const note = memo.trim()

  if (isDispute(order)) {
    const amount = Number(refund)
    const refundValid = refund.trim() !== '' && Number.isInteger(amount) && amount > 0 && amount <= order.amount
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={!note}
          title={!note ? '거절 사유를 처리 메모에 입력하세요.' : undefined}
          onClick={() =>
            onUpdate(
              order.id,
              { status: 'delivered', adminNote: `환불 거절 · ${note}` },
              `${order.id} 환불 요청을 거절했습니다.`,
            )
          }
        >
          환불 거절
        </button>
        <button
          type="button"
          className="admin-btn"
          disabled={!refundValid}
          title={!refundValid ? '부분 환불 금액을 확인하세요.' : undefined}
          onClick={() =>
            onUpdate(
              order.id,
              { status: 'refunded', refundedAmount: amount, adminNote: `부분 환불${note ? ` · ${note}` : ''}` },
              `${order.id} ${won(amount)} 부분 환불했습니다.`,
            )
          }
        >
          부분 환불
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() =>
            onUpdate(
              order.id,
              { status: 'refunded', refundedAmount: order.amount, adminNote: `전액 환불${note ? ` · ${note}` : ''}` },
              `${order.id} ${won(order.amount)} 전액 환불했습니다.`,
            )
          }
        >
          전액 환불
        </button>
      </>
    )
  }

  if (order.status === 'paid' || order.status === 'preparing') {
    const trackingNo = tracking.trim()
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={!note}
          title={!note ? '취소 사유를 입력하세요.' : undefined}
          onClick={() =>
            onUpdate(
              order.id,
              { status: 'cancelled', delayDays: undefined, adminNote: `대리 취소 · ${note}` },
              `${order.id} 주문을 취소했습니다.`,
            )
          }
        >
          주문 취소
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={!trackingNo}
          title={!trackingNo ? '송장번호를 입력하세요.' : undefined}
          onClick={() =>
            onUpdate(
              order.id,
              { status: 'shipping', trackingNo, delayDays: undefined, adminNote: '판매자 대신 발송 처리' },
              `${order.id} 발송 처리했습니다. (송장 ${trackingNo})`,
            )
          }
        >
          발송 처리
        </button>
      </>
    )
  }

  if (order.status === 'shipping') {
    return (
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        onClick={() =>
          onUpdate(order.id, { status: 'delivered', adminNote: '판매자 대신 배송 완료 처리' }, `${order.id} 배송 완료 처리했습니다.`)
        }
      >
        배송 완료 처리
      </button>
    )
  }

  return null
}
