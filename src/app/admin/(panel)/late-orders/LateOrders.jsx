'use client'

import { useState } from 'react'
import { Badge, Empty, Flash, PageHead, StatRow, Tabs } from '../_ui/ui.jsx'
import { won } from '../_ui/format.js'

// 발송 지연 관리. 단계: 기한 당일 판매자 알림 → 기한 지남 판매자 재알림(예약 작업) → (켜져 있으면) N일 지나면 자동 취소·환불.
// '지금 취소·환불'은 주문 관리의 취소와 같은 처리입니다(토스 부분 취소 + 재고 복구).

function stepOf(o, autoDays) {
  if (o.lateDays === 0) return ['오늘 마감', 'blue']
  if (autoDays && o.lateDays >= autoDays - 1) return [o.lateDays >= autoDays ? '자동 취소 대상' : '내일 자동 취소', 'red']
  return [`${o.lateDays}일 지남`, o.lateDays >= 2 ? 'red' : 'orange']
}

export default function LateOrders({ initialOrders, summary, autoDays, dbError }) {
  const [orders, setOrders] = useState(initialOrders)
  const [tab, setTab] = useState(summary.late ? 'late' : 'today')
  const [flash, setFlash] = useState('')
  const [busy, setBusy] = useState(null)

  const cancel = async (o) => {
    if (!window.confirm(`${o.shopName} · ${o.items}\n주문을 취소하고 손님께 ${won(o.total)}을 환불할까요?`)) return
    setBusy(o.id)
    setFlash('')
    try {
      const res = await fetch(`/api/admin/orders/${o.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', reason: `발송 기한 ${o.lateDays}일 지남` }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `처리하지 못했습니다. (${res.status})`)
      setOrders((list) => list.filter((x) => x.id !== o.id))
      setFlash(data.message ?? '취소·환불했습니다.')
    } catch (e) {
      setFlash(e.message)
    } finally {
      setBusy(null)
    }
  }

  const shown = orders.filter((o) => (tab === 'late' ? o.lateDays > 0 : o.lateDays === 0))
  return (
    <>
      <PageHead title="발송 지연" desc="결제했지만 아직 보내지 않은 주문 · 발송 기한 기준" />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>목록을 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}
      <StatRow
        stats={[
          { label: '오늘 발송 마감', value: `${orders.filter((o) => o.lateDays === 0).length}건` },
          { label: '기한 지남', value: `${orders.filter((o) => o.lateDays > 0).length}건`, tone: orders.some((o) => o.lateDays > 0) ? 'orange' : undefined },
          autoDays
            ? { label: '자동 취소 대상', value: `${orders.filter((o) => o.lateDays >= autoDays).length}건`, tone: 'red', hint: `기한 ${autoDays}일 지나면` }
            : { label: '자동 취소', value: '꺼짐', hint: '환경 변수로 켜기' },
        ]}
      />

      <section className="admin-panel">
        <div className="admin-panel__head">
          <h2>처리 단계</h2>
        </div>
        <ol className="late-ladder">
          <li>
            <b>기한 당일</b>
            <strong>판매자 알림</strong>
            <small>사이트 알림 + 메일</small>
          </li>
          <li>
            <b>기한 +1일</b>
            <strong>판매자 재알림</strong>
            <small>이 화면에 표시</small>
          </li>
          <li className={autoDays ? 'is-danger' : ''}>
            <b>{autoDays ? `기한 +${autoDays}일` : '자동 취소'}</b>
            <strong>{autoDays ? '자동 취소·전액 환불' : '꺼짐'}</strong>
            <small>{autoDays ? '매일 0시 30분 예약 작업' : '관리자가 직접 취소'}</small>
          </li>
        </ol>
      </section>

      <section className="admin-panel">
        <Flash message={flash} />
        <Tabs
          tabs={[
            { value: 'late', label: '기한 지남', count: orders.filter((o) => o.lateDays > 0).length },
            { value: 'today', label: '오늘 마감', count: orders.filter((o) => o.lateDays === 0).length },
          ]}
          value={tab}
          onChange={setTab}
        />
        {shown.length === 0 ? (
          <Empty>{tab === 'late' ? '기한이 지난 주문이 없습니다.' : '오늘 마감인 주문이 없습니다.'}</Empty>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>판매자</th>
                  <th>상품</th>
                  <th className="admin-table__num">금액</th>
                  <th>결제</th>
                  <th>발송 기한</th>
                  <th>상태</th>
                  <th className="admin-table__actions">처리</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const [label, tone] = stepOf(o, autoDays)
                  return (
                    <tr key={o.id}>
                      <td>{o.shopName}</td>
                      <td>{o.items}</td>
                      <td className="admin-table__num">{won(o.total)}</td>
                      <td>{o.paidAt}</td>
                      <td>{o.shipByLabel}</td>
                      <td>
                        <Badge tone={tone}>{label}</Badge>
                      </td>
                      <td className="admin-table__actions">
                        {o.lateDays > 0 && (
                          <button type="button" className="admin-btn admin-btn--danger" disabled={busy === o.id} onClick={() => cancel(o)}>
                            {busy === o.id ? '처리 중…' : '취소·환불'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
