'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { collectSpeech } from './speechResults.js'

// Web Speech API: 중간 인식 글은 바로 보여 주고 확정 문장만 onText로 붙입니다.
// onInterim을 받으면 부모의 입력칸에 임시 글을 표시하고, 없으면 버튼 아래에 표시합니다.
// AI 호출·상품 칸 채우기는 하지 않습니다. 별도 버튼을 눌렀을 때만 실행합니다.
const noop = () => () => {}
const Recognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null)

export default function VoiceButton({ onText, onInterim, onListeningChange, label = '말로 적기', disabled = false }) {
  const supported = useSyncExternalStore(noop, () => Boolean(Recognition()), () => false)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const rec = useRef(null)
  const callbacks = useRef({ onText, onInterim, onListeningChange })
  useEffect(() => {
    callbacks.current = { onText, onInterim, onListeningChange }
  }, [onText, onInterim, onListeningChange])

  useEffect(() => () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    r.onresult = r.onerror = r.onend = null
    r.abort()
  }, [])

  const start = () => {
    const R = Recognition()
    if (!R || rec.current || disabled) return
    setError('')
    setInterim('')
    callbacks.current.onInterim?.('')
    const r = new R()
    const delivered = new Set()
    r.lang = 'ko-KR'
    r.continuous = true
    r.interimResults = true
    const end = () => {
      if (rec.current !== r) return
      rec.current = null
      setListening(false)
      setInterim('')
      callbacks.current.onInterim?.('')
      callbacks.current.onListeningChange?.(false)
    }
    r.onresult = (e) => {
      if (rec.current !== r) return
      const { finalText, interimText } = collectSpeech(e.results, delivered)
      if (finalText) callbacks.current.onText(finalText)
      setInterim(interimText)
      callbacks.current.onInterim?.(interimText)
    }
    r.onerror = (e) => {
      if (rec.current !== r) return
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('마이크를 쓸 수 있게 허락해 주세요. 주소창 옆 자물쇠를 누르면 바꿀 수 있어요.')
      else if (e.error === 'no-speech') setError('말소리가 들리지 않았어요. 다시 눌러 말씀해 주세요.')
      else if (e.error === 'network') setError('음성 인식 연결이 느리거나 끊겼어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
      else if (e.error !== 'aborted') setError('음성을 알아듣지 못했어요. 다시 눌러 주세요.')
      end()
    }
    r.onend = end
    rec.current = r
    try {
      r.start()
      setListening(true)
      callbacks.current.onListeningChange?.(true)
    } catch {
      end()
      setError('마이크를 시작하지 못했어요. 다시 눌러 주세요.')
    }
  }

  if (!supported) return null
  return (
    <span className="mk-voice">
      <button type="button" className={`mk-voice__btn${listening ? ' is-on' : ''}`} onClick={listening ? () => rec.current?.stop() : start} aria-pressed={listening} disabled={disabled && !listening}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {listening ? '듣는 중… 누르면 멈춰요' : label}
      </button>
      {!onInterim && interim && <span className="mk-field__hint" role="status">인식 중: {interim}</span>}
      {error && <span className="mk-field__error" role="alert">{error}</span>}
    </span>
  )
}
