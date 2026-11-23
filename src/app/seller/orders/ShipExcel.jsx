'use client'

import { useRef, useState } from 'react'
import { downloadFile } from '@/lib/excel/download.js'

// 주문 확인 → 엑셀로 한꺼번에 발송 처리 (GET·POST /api/seller/orders/excel)
//   1) 보낼 주문 엑셀 받기 → 2) 송장번호 적어 올리기(확인만) → 3) [발송 처리]로 실제 처리
// 결과는 주문마다 보여 줍니다. 처리된 주문은 onShipped로 목록에도 바로 반영합니다.

const TAG = {
  ready: ['발송 가능', 'is-ok'],
  done: ['발송 완료', 'is-ok'],
  failed: ['실패', 'is-bad'],
  skipped: ['건너뜀', ''],
}

async function send(file, apply) {
  const form = new FormData()
  form.append('file', file)
  form.append('apply', apply ? '1' : '0')
  const res = await fetch('/api/seller/orders/excel', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '처리하지 못했어요.')
  return data
}

export default function ShipExcel({ toShipCount, onShipped }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null) // { results, summary, notice, applied }
  const [busy, setBusy] = useState('') // 'download' | 'check' | 'apply'
  const [error, setError] = useState('')

  const download = async () => {
    setBusy('download')
    setError('')
    try {
      await downloadFile('/api/seller/orders/excel', '발송할주문.xlsx')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const check = async (picked) => {
    if (!picked) return
    setFile(picked)
    setResult(null)
    setBusy('check')
    setError('')
    try {
      setResult({ ...(await send(picked, false)), applied: false })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
      if (input.current) input.current.value = ''
    }
  }

  const apply = async () => {
    setBusy('apply')
    setError('')
    try {
      const data = await send(file, true)
      setResult({ ...data, applied: true })
      onShipped(data.results.filter((r) => r.result === 'done' && r.item).map((r) => r.item), data.summary)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const reset = () => {
    setFile(null)
    setResult(null)
    setError('')
  }

  const s = result?.summary
  return (
    <section className="mk-panel">
      <h2 className="mk-panel__title">엑셀로 한꺼번에 발송</h2>
      <p className="mk-shop__hint">
        보낼 주문이 많으면 엑셀로 받아 송장번호만 적어 올리세요. 올리면 먼저 확인 화면이 나오고, [발송 처리]를 눌러야 실제로 바뀌어요.
      </p>

      <div className="mk-reviews__actions">
        <button type="button" className="mk-btn mk-btn--outline" onClick={download} disabled={Boolean(busy) || toShipCount === 0}>
          {busy === 'download' ? '만드는 중…' : `보낼 주문 엑셀 받기${toShipCount ? ` (${toShipCount}건)` : ''}`}
        </button>
        <button type="button" className="mk-btn mk-btn--dark" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
          {busy === 'check' ? '확인하는 중…' : '송장 적은 엑셀 올리기'}
        </button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          hidden
          onChange={(e) => check(e.target.files?.[0])}
        />
        {file && <span className="mk-field__hint">고른 파일: {file.name}</span>}
      </div>

      {error && (
        <p className="mk-import__error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <>
          <p className="mk-seller-flash" role="status">
            {result.applied
              ? `발송 처리 ${s.done}건 · 실패 ${s.failed}건 · 건너뜀 ${s.skipped}건`
              : `발송 가능 ${s.ready}건 · 고칠 것 ${s.failed}건 · 건너뜀 ${s.skipped}건`}
          </p>
          {result.notice && <p className="mk-shop__hint">{result.notice}</p>}

          <div className="mk-import__table-wrap">
            <table className="mk-import__table">
              <thead>
                <tr>
                  <th>엑셀 줄</th>
                  <th>주문번호</th>
                  <th>송장</th>
                  <th>결과</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((r) => (
                  <tr key={r.orderNo} className={r.result === 'failed' ? 'is-bad' : ''}>
                    <td className="mk-import__rows">{r.rows.join(', ')}</td>
                    <td>{r.orderNo}</td>
                    <td>{r.trackingNo ? `${r.carrier || '택배사 없음'} ${r.trackingNo}` : '-'}</td>
                    <td>
                      <span className={`mk-import__tag ${TAG[r.result][1]}`}>{TAG[r.result][0]}</span>
                      {r.result !== 'ready' && <span className="mk-import__msg">{r.message}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mk-reviews__actions">
            {!result.applied && (
              <button type="button" className="mk-btn mk-btn--green" onClick={apply} disabled={Boolean(busy) || s.ready === 0}>
                {busy === 'apply' ? '발송 처리하는 중…' : `${s.ready}건 발송 처리`}
              </button>
            )}
            <button type="button" className="mk-btn mk-btn--outline" onClick={reset} disabled={Boolean(busy)}>
              {result.applied ? '닫기' : '그만두기'}
            </button>
          </div>
          {!result.applied && s.ready > 0 && (
            <p className="mk-field__hint">발송 처리하면 바로 ‘배송 완료’로 바뀌고 손님이 구매 후기를 쓸 수 있어요. 송장은 나중에 주문 화면에서 고칠 수 있어요.</p>
          )}
        </>
      )}
    </section>
  )
}
