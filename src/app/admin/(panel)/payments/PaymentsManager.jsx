'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { matches, num, won } from '../_ui/format.js'
import { DetailList, Drawer, Empty, Flash, PageHead, SearchInput, StatRow, StatusBadge, Tabs, Toolbar } from '../_ui/ui.jsx'

// 결제·수익 관리. 결제 내역은 payments(토스 결제 1건 = 1줄), 수익은 판매자 주문 기준으로 계산합니다.
// 계산 방법: src/lib/admin/orders.js getRevenueStats · docs/toss-payment.md

const TABS = [
  ['all', '전체', () => true],
  ['paid', '결제 완료', (p) => p.status === 'paid'],
  ['ready', '입금 대기', (p) => p.status === 'ready'],
  ['cancelled', '취소·부분 취소', (p) => p.status === 'cancelled' || p.status === 'partial_cancelled'],
  ['failed', '실패', (p) => p.status === 'failed'],
]

export default function PaymentsManager({ payments, revenue, dbError, initialStatus, testMode }) {
  const router = useRouter()
  const [tab, setTab] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const open = payments.find((p) => p.id === openId)
  const filter = TABS.find(([v]) => v === tab)[2]
  const visible = payments.filter(filter).filter((p) => matches(p, query, ['groupId', 'buyerName', 'method', 'paymentKey']))
  const month = revenue?.thisMonth

  // 토스에서 결제 상태를 다시 읽어 DB에 반영합니다. 결제·주문 상태가 함께 바뀔 수 있어 화면을 새로 그립니다.
  const resync = async (id) => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/payments/${id}`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `확인하지 못했습니다. (${res.status})`)
      setFlash('토스 결제 상태를 다시 반영했습니다.')
      setOpenId(null)
      router.refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHead
        title="결제·수익 관리"
        desc="토스페이먼츠 결제 내역을 확인하고, 월별 매출·환불·수수료 수익을 봅니다. 취소·환불 처리는 주문 관리에서 합니다."
      />
      {testMode && (
        <p className="admin-mock">
          <strong>테스트 결제</strong> 토스 테스트 키로 연결되어 있어 실제 돈이 오가지 않습니다. 운영 키로 바꾸면 이 안내가
          사라집니다.
        </p>
      )}
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>결제 데이터를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

      {month && (
        <StatRow
          stats={[
            { label: '이번 달 매출', value: won(month.gross), hint: `주문 ${num(month.orders)}건` },
            { label: '이번 달 환불', value: won(month.refunds), tone: month.refunds ? 'orange' : undefined },
            { label: '이번 달 순매출', value: won(month.net) },
            { label: '이번 달 수수료 수익', value: won(month.commission), hint: '판매자별 수수료율 기준' },
          ]}
        />
      )}

      {revenue && (
        <section className="admin-panel">
          <h2>월별 수익</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>월</th>
                  <th className="admin-table__num">주문</th>
                  <th className="admin-table__num">매출</th>
                  <th className="admin-table__num">환불</th>
                  <th className="admin-table__num">순매출</th>
                  <th className="admin-table__num">수수료 수익</th>
                  <th className="admin-table__num">정산 지급</th>
                </tr>
              </thead>
              <tbody>
                {[...revenue.monthly].reverse().map((m) => (
                  <tr key={m.month}>
                    <td>
                      <strong>{m.month}</strong>
                    </td>
                    <td className="admin-table__num">{num(m.orders)}건</td>
                    <td className="admin-table__num">{won(m.gross)}</td>
                    <td className="admin-table__num">{m.refunds ? `−${won(m.refunds)}` : '-'}</td>
                    <td className="admin-table__num">{won(m.net)}</td>
                    <td className="admin-table__num">
                      <strong>{won(m.commission)}</strong>
                    </td>
                    <td className="admin-table__num">{m.paidOut ? won(m.paidOut) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="admin-panel__note">
            매출 = 결제된 판매자 주문(상품+배송비), 환불 = 처리 완료된 취소·환불, 수수료 수익 = 순매출 × 판매자 수수료율.
            주문한 달 기준이며, PG 수수료는 빠져 있지 않습니다. 정산 지급은 그달에 지급 완료 처리한 금액입니다.
          </p>
        </section>
      )}

      <Flash message={flash} />

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={TABS.map(([value, label, fn]) => ({ value, label, count: payments.filter(fn).length }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="주문번호·구매자·결제수단 검색" />
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>결제 시도</th>
                  <th>주문번호</th>
                  <th>구매자</th>
                  <th>결제 수단</th>
                  <th className="admin-table__num">결제 금액</th>
                  <th className="admin-table__num">남은 금액</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} className="is-clickable" onClick={() => setOpenId(p.id)}>
                    <td>
                      {p.createdAt}
                      {p.paidAt && p.paidAt !== p.createdAt && <span className="admin-table__sub">승인 {p.paidAt}</span>}
                    </td>
                    <td>
                      <strong>{p.groupId}</strong>
                    </td>
                    <td>{p.buyerName}</td>
                    <td>{p.method}</td>
                    <td className="admin-table__num">{won(p.amount)}</td>
                    <td className="admin-table__num">
                      {p.status === 'failed' || p.status === 'ready' ? '-' : won(p.balance)}
                      {p.refunded > 0 && <span className="admin-table__sub">환불 {won(p.refunded)}</span>}
                    </td>
                    <td>
                      <StatusBadge kind="payment" value={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="admin-panel__note">
          토스 상점관리자에서 직접 취소했거나 웹훅이 늦을 때는 결제를 눌러 [토스에서 다시 확인]하면 결제·주문 상태가 맞춰집니다.
        </p>
      </section>

      <Drawer
        open={Boolean(open)}
        title={open && `결제 · ${open.groupId}`}
        onClose={() => {
          setOpenId(null)
          setError('')
        }}
        footer={
          open?.paymentKey && (
            <button type="button" className="admin-btn admin-btn--primary" disabled={saving} onClick={() => resync(open.id)}>
              {saving ? '확인 중…' : '토스에서 다시 확인'}
            </button>
          )
        }
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="payment" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['주문번호', open.groupId],
                ['구매자', open.buyerName],
                ['결제 수단', open.method],
                ['결제 금액', won(open.amount)],
                ['남은 금액', open.status === 'failed' ? null : won(open.balance)],
                ['환불된 금액', open.refunded ? won(open.refunded) : null],
                ['결제 시도', open.createdAt],
                ['승인', open.paidAt],
                ['취소', open.cancelledAt],
                ['가상계좌', open.vbank ? `${open.vbank.account} (기한 ${open.vbank.dueDate})` : null],
                ['실패 사유', open.failReason],
                ['paymentKey', open.paymentKey],
                [
                  '영수증',
                  open.receiptUrl ? (
                    <a key="receipt" href={open.receiptUrl} target="_blank" rel="noreferrer">
                      토스 영수증 열기
                    </a>
                  ) : null,
                ],
              ].filter(([, v]) => v != null)}
            />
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
