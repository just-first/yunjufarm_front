'use client'

import { useState } from 'react'
import { matches, num, pct, won } from '../_ui/format.js'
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
  ['all', '전체'],
  ['pending', '승인 대기'],
  ['active', '운영 중'],
  ['suspended', '정지'],
  ['rejected', '반려'],
]

export default function SellersManager({ initialSellers, initialStatus }) {
  const [sellers, setSellers] = useState(initialSellers)
  const [status, setStatus] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reason, setReason] = useState('')
  const [flash, setFlash] = useState('')

  const open = sellers.find((s) => s.id === openId)
  const visible = sellers
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => matches(s, query, ['name', 'owner', 'region', 'bizNumber']))

  const update = (id, patch, message) => {
    setSellers((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
    setFlash(message)
    setOpenId(null)
    setReason('')
  }

  const active = sellers.filter((s) => s.status === 'active')

  return (
    <>
      <PageHead title="판매자 관리" desc="입점 신청을 승인·반려하고, 운영 중인 판매자의 실적을 확인합니다." />
      <MockNotice />

      <StatRow
        stats={[
          { label: '운영 중', value: `${active.length}곳` },
          {
            label: '승인 대기',
            value: `${sellers.filter((s) => s.status === 'pending').length}건`,
            tone: sellers.some((s) => s.status === 'pending') ? 'orange' : undefined,
          },
          { label: '이번 달 매출 (운영 중)', value: won(active.reduce((sum, s) => sum + s.monthSales, 0)) },
          {
            label: '평균 문의 응답률',
            value: pct(Math.round(active.reduce((sum, s) => sum + s.responseRate, 0) / (active.length || 1))),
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
              count: value === 'all' ? sellers.length : sellers.filter((s) => s.status === value).length,
            }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="농가명·대표자·지역 검색" />
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>판매자</th>
                  <th>상태</th>
                  <th>신청일</th>
                  <th className="admin-table__num">상품</th>
                  <th className="admin-table__num">이번 달 매출</th>
                  <th className="admin-table__num">주문</th>
                  <th className="admin-table__num">평점</th>
                  <th className="admin-table__num">응답률</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} className="is-clickable" onClick={() => setOpenId(s.id)}>
                    <td>
                      <strong>{s.name}</strong>
                      <span className="admin-table__sub">
                        {s.owner} · {s.region}
                      </span>
                    </td>
                    <td>
                      <StatusBadge kind="seller" value={s.status} />
                    </td>
                    <td>{s.appliedAt}</td>
                    <td className="admin-table__num">{num(s.productCount)}</td>
                    <td className="admin-table__num">{won(s.monthSales)}</td>
                    <td className="admin-table__num">{num(s.orderCount)}</td>
                    <td className="admin-table__num">{s.rating ?? '-'}</td>
                    <td className="admin-table__num">{pct(s.responseRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Drawer
        open={Boolean(open)}
        title={open?.name}
        onClose={() => {
          setOpenId(null)
          setReason('')
        }}
        footer={open && <SellerActions seller={open} reason={reason} onUpdate={update} />}
      >
        {open && (
          <>
            <div>
              <StatusBadge kind="seller" value={open.status} />
            </div>
            <DetailList
              rows={[
                ['대표자', open.owner],
                ['연락처', open.phone],
                ['지역', open.region],
                ['사업자번호', open.bizNumber],
                ['신청일', open.appliedAt],
                ['승인일', open.approvedAt],
                ['신청 메모', open.note],
                ['정지 사유', open.suspendReason],
                ['반려 사유', open.rejectReason],
              ].filter(([, v]) => v != null)}
            />
            {(open.status === 'active' || open.status === 'suspended') && (
              <>
                <h3>실적</h3>
                <DetailList
                  rows={[
                    ['이번 달 매출', won(open.monthSales)],
                    ['누적 주문', `${num(open.orderCount)}건`],
                    ['등록 상품', `${num(open.productCount)}개`],
                    ['평점', open.rating],
                    ['문의 응답률', pct(open.responseRate)],
                  ]}
                />
              </>
            )}
            {(open.status === 'pending' || open.status === 'active') && (
              <label className="admin-field">
                <span>{open.status === 'pending' ? '반려 사유' : '정지 사유'}</span>
                <textarea
                  className="admin-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={open.status === 'pending' ? '반려할 때만 입력하세요.' : '정지할 때 입력하세요.'}
                />
              </label>
            )}
          </>
        )}
      </Drawer>
    </>
  )
}

function SellerActions({ seller, reason, onUpdate }) {
  const needReason = !reason.trim()

  if (seller.status === 'pending') {
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={needReason}
          title={needReason ? '반려 사유를 입력하세요.' : undefined}
          onClick={() =>
            onUpdate(seller.id, { status: 'rejected', rejectReason: reason.trim() }, `${seller.name} 입점 신청을 반려했습니다.`)
          }
        >
          반려
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() =>
            onUpdate(seller.id, { status: 'active', approvedAt: '2026-10-24' }, `${seller.name} 입점을 승인했습니다.`)
          }
        >
          입점 승인
        </button>
      </>
    )
  }
  if (seller.status === 'active') {
    return (
      <button
        type="button"
        className="admin-btn admin-btn--danger"
        disabled={needReason}
        title={needReason ? '정지 사유를 입력하세요.' : undefined}
        onClick={() =>
          onUpdate(seller.id, { status: 'suspended', suspendReason: reason.trim() }, `${seller.name} 판매자를 정지했습니다.`)
        }
      >
        판매 정지
      </button>
    )
  }
  if (seller.status === 'suspended') {
    return (
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        onClick={() =>
          onUpdate(seller.id, { status: 'active', suspendReason: undefined }, `${seller.name} 판매자 정지를 해제했습니다.`)
        }
      >
        정지 해제
      </button>
    )
  }
  return null
}
