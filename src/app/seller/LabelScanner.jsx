'use client'

import { useRef, useState } from 'react'
import { shrinkImage, toDataUrl } from './image.js'
import { Spinner } from '@/components/Progress.jsx'

// 가공식품 포장 뒷면의 '표시사항'을 찍으면 AI(Claude Sonnet)가 읽어 아래 칸을 채웁니다. (/api/products/label)
//
// 읽은 값을 바로 저장하지 않고 '확인해 주세요'를 띄웁니다.
// 품목보고번호를 한 자리라도 잘못 읽으면 법정 표시가 틀리기 때문입니다.

// 품목보고번호는 숫자 14자리 안팎입니다. 길이가 너무 다르면 잘못 읽었을 가능성이 큽니다.
const looksLikeReportNo = (value) => /^\d{10,16}$/.test(String(value ?? ''))

// desc: 버튼 위 안내 (단계별 화면은 채운 칸이 다음 단계에 있어 문구가 다릅니다)
export default function LabelScanner({ onRead, desc = '포장 뒷면의 표시사항 표를 찍으면 아래 칸을 채워 드려요.' }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setBusy(true)
    setResult(null)
    setError('')
    try {
      const image = await toDataUrl(await shrinkImage(file))
      const res = await fetch('/api/products/label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.fields) throw new Error(data?.error ?? '사진을 읽지 못했어요.')
      if (data.notLabel) throw new Error('표시사항 표가 보이지 않아요. 포장 뒷면의 표가 잘 나오게 다시 찍어 주세요.')

      const count = Object.keys(data.fields).length
      if (!count) throw new Error('글자를 읽지 못했어요. 밝은 곳에서 다시 찍어 주세요.')
      onRead(data.fields)
      const warnings =
        data.fields.item_report_no && !looksLikeReportNo(data.fields.item_report_no)
          ? ['품목보고번호 자릿수가 이상해요. 포장과 다시 맞춰 보세요.']
          : []
      setResult({ count, unreadable: data.unreadable ?? [], warnings })
    } catch (err) {
      setError(err.message || '사진을 읽지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mk-scan">
      <div className="mk-scan__head">
        <strong>사진으로 한 번에 채우기</strong>
        <p>{desc}</p>
      </div>

      <input ref={inputRef} type="file" accept="image/*" capture="environment" onChange={pick} hidden />
      <button type="button" className="mk-btn mk-btn--dark" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? <Spinner label="사진 읽는 중" /> : '포장 뒷면 찍기'}
      </button>
      {/* AI가 사진을 읽는 동안(10초쯤): 끝을 모르니 오가는 진행 막대 */}
      {busy && (
        <span className="ui-bulk" role="progressbar" aria-label="포장 사진 읽는 중">
          <span className="ui-upload__bar is-indeterminate">
            <span />
          </span>
        </span>
      )}

      {error && (
        <p className="mk-scan__warn" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="mk-scan__result" role="status">
          <p>
            <strong>{result.count}개</strong>를 채웠어요. <b>포장과 한 글자씩 맞는지 꼭 확인해 주세요.</b>
          </p>
          {result.unreadable.length > 0 && (
            <p className="mk-scan__warn">못 읽은 것: {result.unreadable.join(', ')} — 직접 적어 주세요.</p>
          )}
          {result.warnings.map((w) => (
            <p className="mk-scan__warn" key={w}>
              {w}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
