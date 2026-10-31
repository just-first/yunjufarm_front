'use client'

import { useRef, useState } from 'react'

// 가공식품 포장 뒷면의 '표시사항'을 찍으면 아래 칸을 채워 주는 화면입니다.
//
// 지금은 화면 흐름만 만들어 둔 상태라, 사진을 고르면 예시 값이 들어갑니다.
// 실제로 글자를 읽는 일은 서버가 붙은 뒤에 연결합니다.
//
// 읽은 값을 바로 저장하지 않고 '확인해 주세요'를 띄우는 흐름은 그대로 둡니다.
// 품목보고번호를 한 자리라도 잘못 읽으면 법정 표시가 틀리기 때문입니다.

// 서버가 붙기 전까지 보여줄 예시 값입니다. 실제 표시사항 양식을 그대로 옮겼습니다.
const SAMPLE = {
  name: '[윤주톡톡] 유자베이스',
  food_type: '과·채가공품',
  item_report_no: '20261234567890',
  ingredients: '유자 58%, 설탕, 정제수',
  net_weight: '1.9kg',
  consume_by_rule: '만든 날로부터 12개월',
  safety_notice: '개봉 후에는 냉장 보관해 주세요',
}

// 못 읽은 항목을 어떻게 보여주는지 확인할 수 있도록 예시에 하나 넣어 둡니다.
const SAMPLE_UNREADABLE = ['제조원 소재지']

// 품목보고번호는 숫자 14자리입니다. 길이가 다르면 잘못 읽었을 가능성이 큽니다.
const looksLikeReportNo = (value) => /^\d{14}$/.test(String(value ?? ''))

export default function LabelScanner({ onRead }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setBusy(true)
    setResult(null)
    // 읽는 데 시간이 걸린다는 느낌만 주기 위한 지연입니다. 서버를 붙이면 없앱니다.
    setTimeout(() => {
      const warnings = looksLikeReportNo(SAMPLE.item_report_no)
        ? []
        : ['품목보고번호가 14자리 숫자가 아니에요. 포장과 다시 맞춰 보세요.']
      onRead(SAMPLE)
      setResult({ count: Object.keys(SAMPLE).length, unreadable: SAMPLE_UNREADABLE, warnings })
      setBusy(false)
    }, 700)
  }

  return (
    <div className="mk-scan">
      <div className="mk-scan__head">
        <strong>사진으로 한 번에 채우기</strong>
        <p>포장 뒷면의 표시사항 표를 찍으면 아래 칸을 채워 드려요.</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={pick}
        hidden
      />
      <button
        type="button"
        className="mk-btn mk-btn--dark"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        {busy ? '읽는 중…' : '포장 뒷면 찍기'}
      </button>

      {result && (
        <div className="mk-scan__result" role="status">
          <p>
            <strong>{result.count}개</strong>를 채웠어요.{' '}
            <b>맞게 들어갔는지 꼭 확인해 주세요.</b>
          </p>
          {result.unreadable.length > 0 && (
            <p className="mk-scan__warn">
              흐려서 못 읽은 것: {result.unreadable.join(', ')} — 직접 적어 주세요.
            </p>
          )}
          {result.warnings.map((w) => (
            <p className="mk-scan__warn" key={w}>
              {w}
            </p>
          ))}
          <p className="mk-scan__note">예시 값입니다. 사진을 실제로 읽는 기능은 아직 붙지 않았어요.</p>
        </div>
      )}
    </div>
  )
}
