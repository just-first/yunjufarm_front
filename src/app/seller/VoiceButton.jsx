'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

// 말로 적기. 브라우저 내장 음성 인식(Web Speech API, 크롬·엣지·사파리)을 써서 비용이 들지 않습니다.
// 말한 문장을 글 칸 끝에 붙여 줍니다(onText). 지원하지 않는 브라우저에서는 버튼을 숨깁니다.
// 타자가 어려운 생산자가 상품 특징을 말로 남기고 'AI로 다듬기'를 누르게 하려는 것입니다.

const noop = () => () => {}
const Recognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null)

export default function VoiceButton({ onText, label = '말로 적기' }) {
  // 서버에서는 false, 브라우저에서는 실제 지원 여부. (그리는 도중 window를 읽지 않게 합니다)
  const supported = useSyncExternalStore(noop, () => Boolean(Recognition()), () => false)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const rec = useRef(null)
  const send = useRef(onText)
  useEffect(() => {
    send.current = onText
  }, [onText])

  useEffect(() => () => rec.current?.abort(), [])

  const start = () => {
    const R = Recognition()
    if (!R) return
    setError('')
    const r = new R()
    r.lang = 'ko-KR'
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      const text = [...e.results].slice(e.resultIndex).filter((x) => x.isFinal).map((x) => x[0].transcript.trim()).join(' ')
      if (text) send.current(text)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('마이크를 쓸 수 있게 허락해 주세요. 주소창 옆 자물쇠를 누르면 바꿀 수 있어요.')
      else if (e.error === 'no-speech') setError('말소리가 들리지 않았어요. 다시 눌러 말씀해 주세요.')
      else if (e.error !== 'aborted') setError('음성을 알아듣지 못했어요. 다시 눌러 주세요.')
    }
    r.onend = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }
  const stop = () => rec.current?.stop()

  if (!supported) return null
  return (
    <span className="mk-voice">
      <button type="button" className={`mk-voice__btn${listening ? ' is-on' : ''}`} onClick={listening ? stop : start} aria-pressed={listening}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {listening ? '듣는 중… 누르면 멈춰요' : label}
      </button>
      {error && (
        <span className="mk-field__error" role="alert">
          {error}
        </span>
      )}
    </span>
  )
}
