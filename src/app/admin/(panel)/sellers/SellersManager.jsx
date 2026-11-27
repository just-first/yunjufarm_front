'use client'

import { useState } from 'react'
import { matches, num, pct, won } from '../_ui/format.js'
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
import TossSellerField from './TossSellerField.jsx'

// 입점 승인·반려, 판매 정지·해제는 PATCH /api/admin/sellers/:id로 DB(seller_profiles)에 저장됩니다.
// 승인하면 그 계정에 생산자 센터가 바로 열리고, 정지하면 생산자 센터가 막히고 상품이 손님 화면에서 빠집니다.

const TABS = [
  ['all', '전체'],
  ['pending', '승인 대기'],
  ['active', '운영 중'],
  ['suspended', '정지'],
  ['rejected', '반려'],
]

// 실패하면 서버가 보낸 이유를 담아 throw 합니다.
async function patch(id, body) {
  const res = await fetch(`/api/admin/sellers/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data.item
}

// 운영 점수 등급 → 배지 색 (기준값은 src/lib/seller/scoreRules.js GRADE_RULES)
const GRADE_TONE = { good: 'green', ok: 'blue', watch: 'orange', none: 'gray' }

function ScoreBadge({ score }) {
  if (!score) return '-'
  return (
    <>
      <Badge tone={GRADE_TONE[score.grade]}>{score.gradeLabel}</Badge>
      {score.smallSample && score.grade !== 'none' && <span className="admin-table__sub">주문이 적어 참고용</span>}
    </>
  )
}

export default function SellersManager({ initialSellers, initialStatus, dbError, scores = null, payoutEnabled = false }) {
  const [sellers, setSellers] = useState(initialSellers)
  const [status, setStatus] = useState(TABS.some(([v]) => v === initialStatus) ? initialStatus : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reason, setReason] = useState('')
  const [flash, setFlash] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = sellers.find((s) => s.id === openId)
  const visible = sellers
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => matches(s, query, ['name', 'owner', 'region', 'bizNumber']))

  const update = async (id, action, message) => {
    setSaving(true)
    setError('')
    try {
      const item = await patch(id, { action, reason: reason.trim() })
      setSellers((list) => list.map((s) => (s.id === id ? item : s)))
      setFlash(message)
      setOpenId(null)
      setReason('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const active = sellers.filter((s) => s.status === 'active')
  // 문의를 한 번도 안 받은 판매자(응답률 없음)는 평균에서 뺍니다.
  const rated = active.filter((s) => s.responseRate != null)

  const saveCommission = async (id, rate) => {
    setSaving(true)
    setError('')
    try {
      const item = await patch(id, { action: 'commission', rate })
      setSellers((list) => list.map((s) => (s.id === id ? item : s)))
      setFlash(`${item.name} 수수료율을 ${item.commissionRate}%로 바꿨습니다. 다음 정산부터 적용됩니다.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHead title="판매자 관리" desc="입점 신청을 승인·반려하고, 운영 중인 판매자의 실적을 확인합니다." />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>판매자 데이터를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}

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
            value: rated.length ? pct(Math.round(rated.reduce((sum, s) => sum + s.responseRate, 0) / rated.length)) : '-',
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
                  <th>운영 점수</th>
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
                    <td>
                      <ScoreBadge score={scores?.[s.id]} />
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
        title={open?.name}
        onClose={() => {
          setOpenId(null)
          setReason('')
          setError('')
        }}
        footer={open && <SellerActions seller={open} reason={reason} saving={saving} onUpdate={update} />}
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
                ['이메일', open.email],
                ['지역', open.region],
                ['사업장 소재지', open.address],
                ['사업자번호', open.bizNumber],
                ['개업일자', open.bizOpenDate],
                ['사업자 확인', open.bizCheck],
                ['통신판매업신고번호', open.mailOrderNumber],
                ['신청일', open.appliedAt],
                ['승인일', open.approvedAt],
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
                <SellerScore score={scores?.[open.id]} />
                <CommissionField key={open.id} seller={open} saving={saving} onSave={saveCommission} />
                {payoutEnabled && open.status === 'active' && <TossSellerField key={`toss-${open.id}`} sellerId={open.id} />}
              </>
            )}
            {error && (
              <p className="admin-mock" role="alert">
                {error}
              </p>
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

function SellerActions({ seller, reason, saving, onUpdate }) {
  const needReason = !reason.trim()

  if (seller.status === 'pending') {
    return (
      <>
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={saving || needReason}
          title={needReason ? '반려 사유를 입력하세요.' : undefined}
          onClick={() => onUpdate(seller.id, 'reject', `${seller.name} 입점 신청을 반려했습니다.`)}
        >
          반려
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={saving}
          onClick={() => onUpdate(seller.id, 'approve', `${seller.name} 입점을 승인했습니다.`)}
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
        disabled={saving || needReason}
        title={needReason ? '정지 사유를 입력하세요.' : undefined}
        onClick={() => onUpdate(seller.id, 'suspend', `${seller.name} 판매자를 정지했습니다.`)}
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
        disabled={saving}
        onClick={() => onUpdate(seller.id, 'resume', `${seller.name} 판매자 정지를 해제했습니다.`)}
      >
        정지 해제
      </button>
    )
  }
  return null
}

// 운영 점수 — 표시만 합니다. 이 점수로 판매가 자동으로 막히지 않고, 정지 여부는 관리자가 판단합니다.
function SellerScore({ score }) {
  if (!score) return null
  return (
    <>
      <h3>운영 점수 (최근 {score.days}일)</h3>
      <DetailList
        rows={[
          ['등급', <ScoreBadge key="grade" score={score} />],
          ['주문 수', score.text.orders],
          ['발송 지연률', score.text.ship],
          ['문의 응답', score.text.reply],
          ['취소·환불률', score.text.claim],
        ]}
      />
      <p className="admin-panel__note">
        등급은 세 지표 중 가장 낮은 것을 따릅니다. 자동 불이익은 없으니 사정을 확인한 뒤 판단하세요.
      </p>
    </>
  )
}

function CommissionField({ seller, saving, onSave }) {
  const [rate, setRate] = useState(seller.commissionRate == null ? '' : String(seller.commissionRate))
  const changed = rate.trim() !== '' && Number(rate) !== seller.commissionRate
  return (
    <label className="admin-field">
      <span>수수료율 (%) — 다음 정산부터 적용</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="admin-input"
          type="number"
          min="0"
          max="100"
          step="0.01"
          inputMode="decimal"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
        />
        <button
          type="button"
          className="admin-btn"
          disabled={saving || !changed}
          onClick={() => onSave(seller.id, Number(rate))}
        >
          저장
        </button>
      </div>
    </label>
  )
}
