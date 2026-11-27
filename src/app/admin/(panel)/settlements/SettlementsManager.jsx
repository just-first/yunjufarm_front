'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { matches, won } from '../_ui/format.js'
import {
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
import { payoutActive } from '@/lib/payments/payoutLabels.js'
import { PayoutBadge, TossPayoutBar, TossPayoutDetail } from './TossPayout.jsx'
import SettlementDownloads from './SettlementDownloads.jsx'
import UpcomingBySeller from './UpcomingBySeller.jsx'

const TABS = [
  ['scheduled', '지급 예정'],
  ['held', '보류'],
  ['paid', '지급 완료'],
  ['all', '전체'],
]

// 정산 데이터·처리: src/lib/admin/orders.js (실제 DB). 송금은 직접 하고 여기서 완료 처리합니다.
async function call(method, body) {
  const res = await fetch('/api/admin/settlements', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `처리하지 못했습니다. (${res.status})`)
  return data
}

/** 어제(KST) 'YYYY-MM-DD' */
const yesterday = () => new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export default function SettlementsManager({ initialSettlements, initialStatus, dbError, payoutEnabled = false, upcoming = null, payDay = '' }) {
  // 정산을 만든 뒤 '판매자별 정산 예정 금액'(서버에서 계산)을 다시 읽어 옵니다.
  const router = useRouter()
  const [settlements, setSettlements] = useState(initialSettlements)
  const [status, setStatus] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'scheduled')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState([])
  const [flash, setFlash] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [periodEnd, setPeriodEnd] = useState(yesterday)

  const open = settlements.find((s) => s.id === openId)
  const visible = settlements
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => matches(s, query, ['sellerName']))
  // 토스 송금이 진행 중인 정산은 직접 지급 완료·다시 요청할 수 없어 고르지 못하게 합니다. (서버도 막음)
  const selectable = visible.filter((s) => s.status === 'scheduled' && !payoutActive(s))
  // 탭·검색으로 안 보이게 된 행은 선택에서 빼고 셉니다.
  const picked = selected.filter((id) => selectable.some((s) => s.id === id))
  const allPicked = selectable.length > 0 && picked.length === selectable.length

  const update = async (ids, action, message) => {
    setSaving(true)
    setError('')
    try {
      const { items } = await call('PATCH', { ids, action, reason: reason.trim() })
      setSettlements((list) => list.map((s) => items.find((it) => it.id === s.id) ?? s))
      setSelected((list) => list.filter((id) => !ids.includes(id)))
      setFlash(items.length < ids.length ? `${message} (${ids.length - items.length}건은 이미 처리돼 건너뜀)` : message)
      setOpenId(null)
      setReason('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const generate = async () => {
    setSaving(true)
    setError('')
    try {
      const { created, skipped, items } = await call('POST', { periodEnd })
      setSettlements((list) => [...items, ...list])
      setStatus('scheduled')
      router.refresh()
      const done = created ? `${periodEnd}까지의 정산 ${created}건을 만들었습니다.` : '새로 정산할 주문이 없습니다.'
      setFlash(
        skipped
          ? `${created ? `${done} ` : ''}같은 주문을 동시에 정산하는 중이라 ${skipped}건은 건너뛰었습니다. 새로고침해 확인하세요.`
          : done,
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // 토스 지급대행 응답(송금 칸만 담긴 정산)을 화면 목록에 덮어씁니다.
  const mergeItems = (items) => setSettlements((list) => list.map((s) => ({ ...s, ...items.find((it) => it.id === s.id) })))
  const payoutProps = { saving, setSaving, onItems: mergeItems, onFlash: setFlash, onError: setError }

  const toggle = (id) => setSelected((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]))

  const scheduled = settlements.filter((s) => s.status === 'scheduled')
  // 가장 최근 정산 기간을 "이번 기간"으로 봅니다.
  const latestPeriod = settlements.reduce((max, s) => (s.period > max ? s.period : max), '')
  const pickedTotal = settlements.filter((s) => picked.includes(s.id)).reduce((sum, s) => sum + s.payout, 0)

  return (
    <>
      <PageHead title="정산 관리" desc="판매자별 정산 내역을 확인하고, 송금한 정산을 지급 완료로 처리합니다." />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>정산 데이터를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

      <StatRow
        stats={[
          {
            label: '지급 예정 합계',
            value: won(scheduled.reduce((sum, s) => sum + s.payout, 0)),
            hint: `${scheduled.length}건`,
          },
          {
            label: '보류',
            value: `${settlements.filter((s) => s.status === 'held').length}건`,
            tone: settlements.some((s) => s.status === 'held') ? 'orange' : undefined,
          },
          {
            label: '이번 기간 수수료 합계',
            value: won(settlements.filter((s) => s.period === latestPeriod).reduce((sum, s) => sum + s.commission, 0)),
            hint: latestPeriod,
          },
        ]}
      />

      <Flash message={flash} />
      {error && !open && (
        <p className="admin-mock" role="alert">
          {error}
        </p>
      )}

      <UpcomingBySeller upcoming={upcoming} payDay={payDay} />

      <section className="admin-panel">
        <Toolbar>
          <label className="admin-field" style={{ margin: 0 }}>
            <span>정산 기간 끝 날짜</span>
            <input
              type="date"
              className="admin-input"
              value={periodEnd}
              max={yesterday()}
              onChange={(e) => setPeriodEnd(e.target.value)}
            />
          </label>
          <button type="button" className="admin-btn admin-btn--primary" disabled={saving || !periodEnd} onClick={generate}>
            정산 만들기
          </button>
        </Toolbar>
        <p className="admin-panel__note">
          이 날짜까지 구매 확정된 주문(배송 완료 뒤 손님이 확정했거나 자동 확정된 주문) 중 아직 정산되지 않은 주문을 판매자별로 묶습니다. 수수료는 판매자별
          수수료율, 지급 예정일은 기간 끝 + 7일입니다.
        </p>
      </section>

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={status}
            onChange={setStatus}
            tabs={TABS.map(([value, label]) => ({
              value,
              label,
              count: value === 'all' ? settlements.length : settlements.filter((s) => s.status === value).length,
            }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="판매자 검색" />
        </Toolbar>

        {selectable.length > 0 && (
          <Toolbar>
            <span className="admin-table__sub">
              {picked.length ? `${picked.length}건 선택 · ${won(pickedTotal)}` : '지급할 정산을 선택하세요.'}
            </span>
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={!picked.length || saving}
              onClick={() => update(picked, 'pay', `정산 ${picked.length}건을 지급 완료 처리했습니다.`)}
            >
              선택 지급 완료
            </button>
          </Toolbar>
        )}
        {payoutEnabled && selectable.length > 0 && (
          <TossPayoutBar picked={settlements.filter((s) => picked.includes(s.id))} {...payoutProps} />
        )}

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="지급 예정 전체 선택"
                      checked={allPicked}
                      disabled={!selectable.length}
                      onChange={() => setSelected(allPicked ? [] : selectable.map((s) => s.id))}
                    />
                  </th>
                  <th>판매자</th>
                  <th>정산 기간</th>
                  <th className="admin-table__num">매출</th>
                  <th className="admin-table__num">환불</th>
                  <th className="admin-table__num">수수료</th>
                  <th className="admin-table__num">지급액</th>
                  <th>지급 예정일</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} className="is-clickable" onClick={() => setOpenId(s.id)}>
                    {/* 체크박스를 눌러도 상세 패널이 열리지 않도록 클릭을 여기서 멈춥니다. */}
                    <td onClick={(e) => e.stopPropagation()}>
                      {s.status === 'scheduled' && !payoutActive(s) && (
                        <input
                          type="checkbox"
                          aria-label={`${s.sellerName} 선택`}
                          checked={picked.includes(s.id)}
                          onChange={() => toggle(s.id)}
                        />
                      )}
                    </td>
                    <td>
                      <strong>{s.sellerName}</strong>
                    </td>
                    <td>{s.period}</td>
                    <td className="admin-table__num">{won(s.sales)}</td>
                    <td className="admin-table__num">{s.refunds ? `−${won(s.refunds)}` : '-'}</td>
                    <td className="admin-table__num">
                      {won(s.commission)}
                      <span className="admin-table__sub">{s.commissionRate}%</span>
                    </td>
                    <td className="admin-table__num">
                      <strong>{won(s.payout)}</strong>
                    </td>
                    <td>
                      {s.payoutDate}
                      {s.paidAt && <span className="admin-table__sub">지급 {s.paidAt}</span>}
                    </td>
                    <td>
                      <StatusBadge kind="settlement" value={s.status} />
                      <PayoutBadge settlement={s} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="admin-panel__note">
          {payoutEnabled
            ? '토스로 송금 요청하면 송금이 끝날 때 자동으로 지급 완료로 바뀝니다. 직접 송금했다면 지급 완료 처리를 누르세요.'
            : '지급은 판매자 계좌로 직접 송금한 뒤 여기서 완료 처리합니다. 지급대행(자동 송금) 연동은 2차 오픈 예정입니다.'}
        </p>
      </section>

      <SettlementDownloads />

      <Drawer
        open={Boolean(open)}
        title={open && `${open.sellerName} 정산`}
        onClose={() => {
          setOpenId(null)
          setReason('')
          setError('')
        }}
        footer={open && <SettlementActions settlement={open} reason={reason} saving={saving} onUpdate={update} />}
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="settlement" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['정산 기간', open.period],
                ['지급 예정일', open.payoutDate],
                ['지급일', open.paidAt],
                ['입금 계좌', open.bank],
                ['정산 주문 수', `${open.itemCount}건`],
                ['보류 사유', open.holdReason],
              ].filter(([, v]) => v != null)}
            />
            <h3>정산 내역</h3>
            <DetailList
              rows={[
                ['매출', won(open.sales)],
                ['환불', open.refunds ? `−${won(open.refunds)}` : won(0)],
                ['정산 대상', won(open.net)],
                [`수수료 (${open.commissionRate}%)`, `−${won(open.commission)}`],
                ['지급액', <strong key="p">{won(open.payout)}</strong>],
              ]}
            />
            <TossPayoutDetail settlement={open} {...payoutProps} />
            {open.status === 'scheduled' && !payoutActive(open) && (
              <label className="admin-field">
                <span>보류 사유</span>
                <textarea
                  className="admin-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="지급을 보류할 때 입력하세요."
                />
              </label>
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

function SettlementActions({ settlement: s, reason, saving, onUpdate }) {
  // 토스 송금이 진행 중이면 보류·직접 지급 완료를 막습니다. (끝나면 웹훅이 지급 완료로 바꿉니다)
  if (payoutActive(s)) return null
  if (s.status === 'scheduled') {
    const needReason = !reason.trim()
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={needReason || saving}
          title={needReason ? '보류 사유를 입력하세요.' : undefined}
          onClick={() => onUpdate([s.id], 'hold', `${s.sellerName} 정산을 보류했습니다.`)}
        >
          보류
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={saving}
          onClick={() => onUpdate([s.id], 'pay', `${s.sellerName} 정산 ${won(s.payout)}을 지급 완료 처리했습니다.`)}
        >
          지급 완료 처리
        </button>
      </>
    )
  }
  if (s.status === 'held') {
    return (
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={saving}
        onClick={() => onUpdate([s.id], 'release', `${s.sellerName} 정산 보류를 해제했습니다.`)}
      >
        보류 해제
      </button>
    )
  }
  return null
}
