'use client'

import { useState } from 'react'
import { matches, won } from '../_ui/format.js'
import {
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

const TABS = [
  ['scheduled', '지급 예정'],
  ['held', '보류'],
  ['paid', '지급 완료'],
  ['all', '전체'],
]

const PAID_AT = '2026-10-24'

export default function SettlementsManager({ initialSettlements, initialStatus }) {
  const [settlements, setSettlements] = useState(initialSettlements)
  const [status, setStatus] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'scheduled')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState([])
  const [flash, setFlash] = useState('')

  const open = settlements.find((s) => s.id === openId)
  const visible = settlements
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => matches(s, query, ['sellerName']))
  const selectable = visible.filter((s) => s.status === 'scheduled')
  // 탭·검색으로 안 보이게 된 행은 선택에서 빼고 셉니다.
  const picked = selected.filter((id) => selectable.some((s) => s.id === id))
  const allPicked = selectable.length > 0 && picked.length === selectable.length

  const update = (ids, patch, message) => {
    setSettlements((list) => list.map((s) => (ids.includes(s.id) ? { ...s, ...patch } : s)))
    setSelected((list) => list.filter((id) => !ids.includes(id)))
    setFlash(message)
    setOpenId(null)
    setReason('')
  }

  const toggle = (id) => setSelected((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]))

  const scheduled = settlements.filter((s) => s.status === 'scheduled')
  // 가장 최근 정산 기간을 "이번 기간"으로 봅니다.
  const latestPeriod = settlements.reduce((max, s) => (s.period > max ? s.period : max), '')
  const pickedTotal = settlements.filter((s) => picked.includes(s.id)).reduce((sum, s) => sum + s.payout, 0)

  return (
    <>
      <PageHead title="정산 관리" desc="판매자별 정산 내역을 확인하고, 송금한 정산을 지급 완료로 처리합니다." />
      <MockNotice />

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
              disabled={!picked.length}
              onClick={() => update(picked, { status: 'paid', paidAt: PAID_AT }, `정산 ${picked.length}건을 지급 완료 처리했습니다.`)}
            >
              선택 지급 완료
            </button>
          </Toolbar>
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
                      {s.status === 'scheduled' && (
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="admin-panel__note">
          지급은 판매자 계좌로 직접 송금한 뒤 여기서 완료 처리합니다. 지급대행(자동 송금) 연동은 2차 오픈 예정입니다.
        </p>
      </section>

      <Drawer
        open={Boolean(open)}
        title={open && `${open.sellerName} 정산`}
        onClose={() => {
          setOpenId(null)
          setReason('')
        }}
        footer={open && <SettlementActions settlement={open} reason={reason} onUpdate={update} />}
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
            {open.status === 'scheduled' && (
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
          </>
        )}
      </Drawer>
    </>
  )
}

function SettlementActions({ settlement: s, reason, onUpdate }) {
  if (s.status === 'scheduled') {
    const needReason = !reason.trim()
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={needReason}
          title={needReason ? '보류 사유를 입력하세요.' : undefined}
          onClick={() => onUpdate([s.id], { status: 'held', holdReason: reason.trim() }, `${s.sellerName} 정산을 보류했습니다.`)}
        >
          보류
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() =>
            onUpdate([s.id], { status: 'paid', paidAt: PAID_AT }, `${s.sellerName} 정산 ${won(s.payout)}을 지급 완료 처리했습니다.`)
          }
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
        onClick={() =>
          onUpdate([s.id], { status: 'scheduled', holdReason: undefined }, `${s.sellerName} 정산 보류를 해제했습니다.`)
        }
      >
        보류 해제
      </button>
    )
  }
  return null
}
