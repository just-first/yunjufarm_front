'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { FONT_SIZES, FONT_SIZE_KEY } from './fontSize.js'

// 글자 크기 고르기. 어르신도 글씨를 키워 볼 수 있게 세 단계로 둡니다.
// 오른쪽 아래 떠 있는 '글자' 버튼(FontSizeFab)을 누르면 큰 버튼 세 개가 펼쳐집니다. (FloatingButtons.jsx)
// 고른 값은 이 브라우저(localStorage)에 남고, 다음에 들어오면 layout.jsx의 짧은 스크립트가
// 화면을 그리기 전에 <html data-font-size>를 먼저 붙여 깜빡임 없이 그 크기로 엽니다.
// 실제 크기는 globals.css의 html[data-font-size] 규칙이 정합니다. (사이트 글씨가 rem이라 함께 커집니다)

const EVENT = 'yunju-font-size'

// 지금 크기는 <html data-font-size>가 기준입니다. 서버에서는 알 수 없으니 '보통'으로 그립니다.
const read = () => document.documentElement.dataset.fontSize || 'normal'
const readOnServer = () => 'normal'
const subscribe = (onChange) => {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

function applyFontSize(value) {
  const root = document.documentElement
  if (value === 'normal') delete root.dataset.fontSize
  else root.dataset.fontSize = value
  try {
    localStorage.setItem(FONT_SIZE_KEY, value)
  } catch {
    // 사생활 보호 모드 등에서 저장이 막혀도 지금 화면에는 적용됩니다.
  }
  window.dispatchEvent(new Event(EVENT))
}

const useFontSize = () => useSyncExternalStore(subscribe, read, readOnServer)

export function FontSizeFab() {
  const size = useFontSize()
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  // 바깥을 누르거나 Esc를 누르면 닫습니다.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="font-fab" ref={boxRef}>
      {open && (
        <div className="font-fab__panel" role="group" aria-label="글자 크기 고르기">
          <p className="font-fab__title">글자 크기</p>
          {FONT_SIZES.map((s) => (
            <button
              key={s.value}
              type="button"
              className="font-fab__option"
              aria-pressed={size === s.value}
              onClick={() => applyFontSize(s.value)}
            >
              <span className={`font-fab__sample font-fab__sample--${s.value}`} aria-hidden="true">
                가
              </span>
              {s.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className={`fab fab--font ${open ? 'is-current' : ''}`}
        aria-expanded={open}
        aria-label="글자 크기 바꾸기"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="fab--font__mark" aria-hidden="true">
          가<span>가</span>
        </span>
        <span className="fab--font__text" aria-hidden="true">
          글자
        </span>
      </button>
    </div>
  )
}
