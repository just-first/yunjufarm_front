'use client'

import { useState } from 'react'
import { Toolbar } from '../_ui/ui.jsx'
import { downloadFile } from '@/lib/settlements/download.js'

// 정산 관리 → 엑셀 받기 두 가지
//   정산 엑셀: GET /api/admin/settlements/export (기간·상태)
//   수수료 세금계산서 자료: GET /api/admin/settlements/tax-invoice (월·기준) — 발행은 홈택스에서 직접

const STATUS_OPTIONS = [
  ['all', '전체 상태'],
  ['scheduled', '지급 예정'],
  ['held', '보류'],
  ['paid', '지급 완료'],
]

/** 지난달(KST) 'YYYY-MM' */
const lastMonth = () => {
  const [y, m] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export default function SettlementDownloads() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [status, setStatus] = useState('all')
  const [month, setMonth] = useState(lastMonth)
  const [basis, setBasis] = useState('period_end')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const run = async (kind, url) => {
    setBusy(kind)
    setError('')
    try {
      await downloadFile(url)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const exportUrl = `/api/admin/settlements/export?${new URLSearchParams({ from, to, status })}`
  const taxUrl = `/api/admin/settlements/tax-invoice?${new URLSearchParams({ month, basis })}`

  return (
    <section className="admin-panel">
      <h2>엑셀 받기</h2>
      <Toolbar>
        <label className="admin-field" style={{ margin: 0 }}>
          <span>정산 종료일 시작</span>
          <input type="date" className="admin-input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="admin-field" style={{ margin: 0 }}>
          <span>정산 종료일 끝</span>
          <input type="date" className="admin-input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="정산 상태">
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className="admin-btn" disabled={Boolean(busy)} onClick={() => run('export', exportUrl)}>
          {busy === 'export' ? '만드는 중…' : '정산 엑셀 받기'}
        </button>
      </Toolbar>
      <p className="admin-panel__note">
        정산 기간 종료일로 고릅니다. 날짜를 비우면 전체 기간입니다. ‘요약’ 시트(정산 한 건 = 한 줄)와 ‘근거 주문’ 시트가 들어
        있습니다.
      </p>

      <Toolbar>
        <label className="admin-field" style={{ margin: 0 }}>
          <span>세금계산서 월</span>
          <input type="month" className="admin-input" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <select className="admin-select" value={basis} onChange={(e) => setBasis(e.target.value)} aria-label="어떤 날짜 기준">
          <option value="period_end">정산 기간 종료일 기준</option>
          <option value="paid">지급 완료일 기준</option>
        </select>
        <button type="button" className="admin-btn" disabled={Boolean(busy) || !month} onClick={() => run('tax', taxUrl)}>
          {busy === 'tax' ? '만드는 중…' : '수수료 세금계산서 자료 받기'}
        </button>
      </Toolbar>
      <p className="admin-panel__note">
        판매자(공급받는자)별 그 달 수수료 합계와 공급가액·세액입니다. 수수료는 부가세 포함 금액으로 가정해 나눴습니다. 실제
        발행은 홈택스에서 직접 하세요.
      </p>
      {error && (
        <p className="admin-mock" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
