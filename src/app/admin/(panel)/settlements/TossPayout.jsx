'use client'

import { useEffect, useState } from 'react'
import { PAYOUT_STATUS, payoutActive } from '@/lib/payments/payoutLabels.js'
import { won } from '../_ui/format.js'
import { Badge, DetailList, Toolbar } from '../_ui/ui.jsx'

// 정산 관리 → 토스 지급대행 (송금 요청 · 상태 · 취소). 서버: /api/admin/payouts → src/lib/admin/payouts.js
// TOSS_PAYOUT_ENABLED=true일 때만 SettlementsManager가 이 컴포넌트들을 그립니다.

async function call(method, body) {
  const res = await fetch('/api/admin/payouts', {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  // 실패해도 송금 칸이 바뀐 정산(items)이 올 수 있어 함께 돌려줍니다.
  if (!res.ok) return { error: data.error ?? `처리하지 못했습니다. (${res.status})`, items: data.items }
  return data
}

const kstDay = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
/** 내일 이후 첫 평일 (KST) */
function nextWeekday() {
  for (let i = 1; i < 8; i += 1) {
    const d = kstDay(Date.now() + i * 86_400_000)
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay()
    if (wd !== 0 && wd !== 6) return d
  }
  return kstDay(Date.now() + 86_400_000)
}

/** 표 상태 칸 아래에 붙는 송금 상태 배지 */
export function PayoutBadge({ settlement: s }) {
  const [label, tone] = PAYOUT_STATUS[s.payoutStatus] ?? []
  if (!label) return null
  return (
    <span className="admin-table__sub">
      <Badge tone={tone}>{label}</Badge>
    </span>
  )
}

/**
 * 선택한 정산을 토스로 송금 요청하는 줄.
 * @param {{ picked: object[], saving: boolean, setSaving: Function, onItems: Function, onFlash: Function, onError: Function }} props
 */
export function TossPayoutBar({ picked, saving, setSaving, onItems, onFlash, onError }) {
  const [scheduleType, setScheduleType] = useState('SCHEDULED')
  const [payoutDate, setPayoutDate] = useState(nextWeekday)
  const [minDate] = useState(() => kstDay(Date.now() + 86_400_000))
  const [balance, setBalance] = useState(null)

  const loadBalance = () =>
    call('GET').then((data) => setBalance(data.error ? { error: data.error } : data.balance))
  useEffect(() => {
    loadBalance()
  }, [])

  const total = picked.reduce((sum, s) => sum + s.payout, 0)
  const blocked = picked.filter((s) => payoutActive(s) || s.payoutStatus === 'COMPLETED')

  const request = async () => {
    const when = scheduleType === 'EXPRESS' ? '지금 바로' : `${payoutDate}에`
    if (!window.confirm(`정산 ${picked.length}건 ${won(total)}을 ${when} 토스로 송금 요청할까요?\n한 건이라도 실패하면 전부 요청되지 않습니다.`)) return
    setSaving(true)
    onError('')
    try {
      const data = await call('POST', { ids: picked.map((s) => s.id), scheduleType, payoutDate: scheduleType === 'SCHEDULED' ? payoutDate : undefined })
      if (data.items) onItems(data.items)
      if (data.error) onError(data.error)
      else onFlash(`정산 ${picked.length}건을 토스로 송금 요청했습니다. 송금이 끝나면 자동으로 지급 완료로 바뀝니다.`)
      loadBalance()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Toolbar>
      <span className="admin-table__sub">
        토스 지급대행 잔액{' '}
        {balance == null ? '확인 중…' : balance.error ? '확인 못 함' : won(balance.available ?? 0)}
        {balance?.pending ? ` (정산 대기 ${won(balance.pending)})` : ''}
      </span>
      <select className="admin-select" value={scheduleType} onChange={(e) => setScheduleType(e.target.value)} aria-label="지급 방식">
        <option value="SCHEDULED">예약 지급</option>
        <option value="EXPRESS">바로 지급 (영업일 08~15시)</option>
      </select>
      {scheduleType === 'SCHEDULED' && (
        <input
          type="date"
          className="admin-input"
          value={payoutDate}
          min={minDate}
          onChange={(e) => setPayoutDate(e.target.value)}
          aria-label="예약 지급일"
        />
      )}
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={!picked.length || blocked.length > 0 || saving}
        title={blocked.length ? '이미 송금을 요청한 정산이 섞여 있습니다.' : undefined}
        onClick={request}
      >
        토스로 송금 요청
      </button>
    </Toolbar>
  )
}

/** 상세 패널의 송금 정보와 취소·정리 버튼 */
export function TossPayoutDetail({ settlement: s, saving, setSaving, onItems, onFlash, onError }) {
  if (!s.payoutStatus) return null
  const [label, tone] = PAYOUT_STATUS[s.payoutStatus] ?? [s.payoutStatus, 'gray']

  const act = async (action, question, message) => {
    if (!window.confirm(question)) return
    setSaving(true)
    onError('')
    try {
      const data = await call('PATCH', { id: s.id, action })
      if (data.items) onItems(data.items)
      if (data.error) onError(data.error)
      else onFlash(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h3>토스 송금</h3>
      <DetailList
        rows={[
          ['상태', <Badge key="s" tone={tone}>{label}</Badge>],
          ['요청 시각', s.payoutRequestedAt],
          ['토스 지급 id', s.payoutId],
          ['오류', s.payoutError],
        ].filter(([, v]) => v != null)}
      />
      {s.payoutStatus === 'REQUESTED' && s.payoutId && (
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={saving}
          onClick={() => act('cancel', '토스 송금 요청을 취소할까요? (예약 지급만 취소됩니다)', `${s.sellerName} 정산의 토스 송금을 취소했습니다.`)}
        >
          송금 요청 취소
        </button>
      )}
      {s.payoutStatus === 'REQUESTED' && !s.payoutId && (
        <button
          type="button"
          className="admin-btn admin-btn--danger"
          disabled={saving}
          onClick={() =>
            act(
              'reset',
              '토스 상점관리자 → 지급대행 내역에서 이 송금이 없는 것을 확인했나요?\n확인했으면 실패로 정리해 다시 요청할 수 있게 합니다.',
              `${s.sellerName} 정산의 송금 요청을 실패로 정리했습니다.`,
            )
          }
        >
          응답 못 받은 요청 정리
        </button>
      )}
    </>
  )
}
