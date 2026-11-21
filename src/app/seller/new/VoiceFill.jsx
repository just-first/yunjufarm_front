'use client'

import { useRef, useState } from 'react'
import VoiceButton from '../VoiceButton.jsx'

// 상품 등록 1단계 맨 위 '말로 한 번에 채우기'.
// 마이크로 말한 문장(고쳐 적을 수도 있음)을 /api/products/voice로 보내 칸별 값을 받고 onFill로 넘깁니다.
// 받은 값을 어디에 어떻게 넣고 무엇을 확인받을지는 SellerWizard가 정합니다.
//
// demo: API를 부르지 않고 예시 값으로 채웁니다. (로그인 없는 데모 화면)

const MAX = 1000
const EXAMPLE = '성환 신고배 7.5키로 한 박스에 4만 5천 원이에요. 당도는 13브릭스 나오고, 발송하는 날 아침에 따서 보내유.'

const DEMO_FIELDS = {
  category: 'produce',
  kind: 'fruit',
  name: '성환 신고배',
  variety: '신고',
  options: [{ amount: '7.5', unit: 'kg', price: 45000, note: '' }],
  brix: '13',
  harvest_note: '발송 당일 아침 수확',
  seller_note: '성환에서 키운 신고배예요. 발송하는 날 아침에 따서 보내 드려요.',
}

// getDraft/onDraft: 적어 둔 글을 부모가 보관해, 단계를 오가며 이 칸이 다시 그려져도 글이 남게 합니다.
export default function VoiceFill({ demo = false, onFill, getDraft, onDraft }) {
  // 한글 조합 중 입력값은 브라우저가 관리하고, 버튼을 누를 때만 읽습니다.
  const input = useRef(null)
  const [initial] = useState(() => getDraft?.() ?? '')
  const [hasText, setHasText] = useState(() => Boolean(initial.trim()))
  const keepDraft = (text) => onDraft?.(text)
  const [interim, setInterim] = useState('')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const append = (said) => {
    if (!input.current) return
    input.current.value = [input.current.value.trim(), said].filter(Boolean).join(' ').slice(0, MAX)
    setHasText(Boolean(input.current.value.trim()))
    keepDraft(input.current.value)
  }

  const fill = async () => {
    const text = input.current?.value.trim() ?? ''
    if (!text || busy || listening) return
    setBusy(true)
    setError('')
    try {
      if (demo) {
        await new Promise((r) => setTimeout(r, 600))
        onFill(DEMO_FIELDS)
        return
      }
      const res = await fetch('/api/products/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim() }),
      }).catch(() => null)
      const data = await res?.json().catch(() => null)
      if (!res?.ok || !data?.fields) {
        setError(data?.error ?? '말씀을 칸으로 나누지 못했어요. 다시 눌러 주거나 직접 적어 주세요.')
        return
      }
      if (!Object.keys(data.fields).length) {
        setError('채울 내용을 찾지 못했어요. 상품 이름과 무게·가격을 넣어 다시 말해 주세요.')
        return
      }
      onFill(data.fields)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mk-scan sw-voicefill">
      <div className="mk-scan__head">
        <strong>말로 한 번에 채우기</strong>
        <p>마이크를 누르고 상품 이름, 무게와 가격, 품종, 자랑할 점을 편하게 말해 주세요. 사투리도 괜찮아요. 채운 값은 아래에서 확인해요.</p>
      </div>
      <VoiceButton onText={append} onInterim={setInterim} onListeningChange={setListening} label="말하기 시작" disabled={busy} />
      <textarea
        ref={input}
        aria-label="말한 내용 (고쳐 적을 수 있어요)"
        rows={3}
        maxLength={MAX}
        readOnly={listening || busy}
        aria-describedby="sw-voice-transcript-note"
        defaultValue={initial}
        onInput={(e) => {
          setHasText(Boolean(e.currentTarget.value.trim()))
          keepDraft(e.currentTarget.value)
        }}
        placeholder={`예) ${EXAMPLE}`}
      />
      {interim && <p className="mk-scan__note" role="status">인식 중: {interim}</p>}
      <p className="mk-scan__note" id="sw-voice-transcript-note">
        {listening ? '말씀하시는 글을 먼저 보여드려요. 말이 끝나면 마이크를 눌러 멈춰 주세요.' : '글을 확인·수정한 뒤 아래 버튼을 누르면 상품 칸을 채워요. 말하는 중에는 칸을 바꾸지 않아요.'}
      </p>
      <button type="button" className="mk-btn mk-btn--dark" onClick={fill} disabled={busy || listening || !hasText}>
        {busy ? '칸을 채우는 중…' : '이 말로 칸 채우기'}
      </button>
      {demo && <p className="mk-scan__note">데모에서는 AI를 부르지 않고 예시 값으로 채워요.</p>}
      {error && (
        <p className="mk-scan__warn" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
