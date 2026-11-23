'use client'

import { useState } from 'react'
import { downloadFile } from '@/lib/excel/download.js'

// 주문 관리 → 주문 목록 엑셀 내려받기 (GET /api/admin/orders/excel, src/lib/admin/orderExcel.js)
// 주문일(KST) 기간·상태로 거릅니다. 상태 값은 서버의 EXPORT_STATUS와 같아야 합니다.

const STATUSES = [
  ['all', '전체 상태'],
  ['before', '배송 전'],
  ['sent', '배송 중·완료·구매 확정'],
  ['claim', '반품·분쟁'],
  ['cancelled', '취소'],
]

const kstDay = (offsetDays = 0) =>
  new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export default function OrdersExport() {
  const [from, setFrom] = useState(() => kstDay(-29))
  const [to, setTo] = useState(() => kstDay())
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const download = async () => {
    setBusy(true)
    setError('')
    try {
      await downloadFile(`/api/admin/orders/excel?${new URLSearchParams({ from, to, status })}`, '주문목록.xlsx')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-panel">
      <h2>주문 목록 엑셀</h2>
      <div className="admin-inline-form">
        <input className="admin-input" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="시작일" />
        <input className="admin-input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="종료일" />
        <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="주문 상태">
          {STATUSES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className="admin-btn admin-btn--primary" disabled={busy || !from || !to} onClick={download}>
          {busy ? '만드는 중…' : '엑셀 받기'}
        </button>
      </div>
      {error && (
        <p className="admin-panel__note" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
