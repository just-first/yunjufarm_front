'use client'

import { useState } from 'react'
import { downloadFile } from '@/lib/settlements/download.js'

// 정산 내역 → 엑셀 받기. 내 정산만 내려받습니다. (GET /api/seller/settlements/export)

export default function SettlementExport() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const download = async () => {
    setBusy(true)
    setError('')
    try {
      await downloadFile(`/api/seller/settlements/export?${new URLSearchParams({ from, to, status })}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel">
      <h2 className="mk-panel__title">정산 내역 엑셀로 받기</h2>
      <div className="mk-field__pair">
        <div className="mk-field">
          <label htmlFor="se-from">정산 끝난 날 (부터)</label>
          <input id="se-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="mk-field">
          <label htmlFor="se-to">정산 끝난 날 (까지)</label>
          <input id="se-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div className="mk-field">
        <label htmlFor="se-status">상태</label>
        <select id="se-status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">전체</option>
          <option value="scheduled">지급 예정</option>
          <option value="held">지급 보류</option>
          <option value="paid">지급 완료</option>
        </select>
      </div>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      <div className="mk-reviews__actions">
        <button type="button" className="mk-btn mk-btn--outline" disabled={busy} onClick={download}>
          {busy ? '만드는 중…' : '엑셀 받기'}
        </button>
      </div>
      <p className="mk-shop__hint">날짜를 비우면 전체 기간이에요. 정산마다 한 줄인 ‘요약’과, 정산에 들어간 주문이 있는 ‘근거 주문’ 시트가 들어 있어요.</p>
    </section>
  )
}
