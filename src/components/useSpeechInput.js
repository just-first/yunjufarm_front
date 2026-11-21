'use client'

import { useEffect, useRef, useState } from 'react'

// 상추봇 음성 입력. 브라우저에 들어 있는 음성 인식(Web Speech API)을 씁니다. API 키·비용 없음.
// - 지원: 크롬·엣지·삼성 인터넷·사파리(iOS 14.5+). 파이어폭스 등 지원하지 않는 브라우저에서는 supported가 false라 버튼을 숨깁니다.
// - 크롬·엣지는 말소리를 구글·마이크로소프트 음성 인식 서버로 보내 글자로 바꿉니다. (사이트 서버에는 소리가 오지 않음)
// - https 주소(또는 localhost)에서만 마이크를 쓸 수 있습니다.
//
// 말하는 동안 onText(지금까지 들은 글)로 입력칸을 채우고, 말을 마치면 onDone(최종 글)을 부릅니다.

const ERRORS = {
  'not-allowed': '마이크 사용이 막혀 있어요. 주소창 왼쪽의 자물쇠(또는 설정) 아이콘을 눌러 마이크를 허용해 주세요.',
  'service-not-allowed': '이 브라우저에서는 음성 인식을 쓸 수 없어요. 글자로 입력해 주세요.',
  'no-speech': '말씀이 들리지 않았어요. 말하기 버튼을 누르고 다시 말씀해 주세요.',
  'audio-capture': '마이크를 찾지 못했어요. 마이크가 연결돼 있는지 확인해 주세요.',
  network: '음성 인식 서버에 연결하지 못했어요. 잠시 후 다시 해 보시거나 글자로 입력해 주세요.',
}

const Recognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null)

export function useSpeechInput({ onText, onDone }) {
  const [supported] = useState(() => Boolean(Recognition()))
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const recRef = useRef(null)
  // 듣는 도중 바뀐 함수(최신 대화 기록을 쓰는 send 등)를 부르도록 늘 최신 것을 둡니다.
  const handlers = useRef({ onText, onDone })
  useEffect(() => {
    handlers.current = { onText, onDone }
  })

  // 창을 닫으면 듣기도 멈춥니다.
  useEffect(() => () => recRef.current?.abort(), [])

  const start = () => {
    const Rec = Recognition()
    if (!Rec || recRef.current) return
    const rec = new Rec()
    rec.lang = 'ko-KR'
    rec.interimResults = true // 말하는 동안 입력칸에 글자가 바로 보이게
    rec.continuous = false // 말을 멈추면 자동으로 끝
    rec.maxAlternatives = 1

    let finalText = ''
    rec.onresult = (e) => {
      let interim = ''
      finalText = ''
      for (const result of e.results) {
        if (result.isFinal) finalText += result[0].transcript
        else interim += result[0].transcript
      }
      handlers.current.onText((finalText + interim).trim())
    }
    rec.onerror = (e) => {
      // aborted: 창을 닫거나 다시 눌러 멈춘 것이라 알리지 않습니다.
      if (e.error !== 'aborted') setError(ERRORS[e.error] ?? '음성을 알아듣지 못했어요. 다시 해 보시거나 글자로 입력해 주세요.')
    }
    rec.onend = () => {
      recRef.current = null
      setListening(false)
      const text = finalText.trim()
      if (text) handlers.current.onDone(text)
    }

    setError('')
    try {
      rec.start()
      recRef.current = rec
      setListening(true)
    } catch {
      setError('음성 인식을 시작하지 못했어요. 잠시 후 다시 눌러 주세요.')
    }
  }

  // 듣는 중에 다시 누르면 지금까지 들은 말로 끝냅니다.
  const stop = () => recRef.current?.stop()

  return { supported, listening, error, start, stop, clearError: () => setError('') }
}
