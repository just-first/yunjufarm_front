'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'

// 메인 화면 팝업. 관리자 → 콘텐츠 관리 → 팝업에서 켠 것만 서버가 넘깁니다. (src/lib/content/home.js listHomePopups)
// 여러 개면 순서대로 하나씩 띄우고, 닫으면 다음 팝업이 뜹니다.
// '오늘 하루 보지 않기'는 그 팝업을 한국 날짜로 오늘까지 이 브라우저에서만 숨깁니다. (서버에 남기지 않음)

const STORAGE_KEY = 'yunju-popup-hidden'
const CHANGED = 'yunju-popup-hidden-change'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

// 숨김 기록 { 팝업 id: 'YYYY-MM-DD' }. 개인정보 보호 모드 등에서 저장소를 못 쓰면 숨김 없이 동작합니다.
function readRaw() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '{}'
  } catch {
    return '{}'
  }
}

const parse = (raw) => {
  try {
    return JSON.parse(raw) ?? {}
  } catch {
    return {}
  }
}

// 다른 탭에서 바꾸거나(storage) 이 탭에서 바꾸면(CHANGED) 다시 읽습니다.
function subscribe(onChange) {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGED, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

function hideToday(id) {
  try {
    const day = today()
    // 지난 날짜 기록은 지우고 오늘 것만 남깁니다.
    const kept = Object.fromEntries(Object.entries(parse(readRaw())).filter(([, d]) => d === day))
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...kept, [id]: day }))
  } catch {
    // 저장 못 해도 지금 화면에서는 닫힙니다(아래 closed).
  }
  window.dispatchEvent(new Event(CHANGED))
}

export default function HomePopup({ popups }) {
  // 서버에서는 null이라 아무것도 그리지 않고, 브라우저에서 숨김 기록을 읽은 뒤에 띄웁니다. (화면 어긋남 방지)
  const raw = useSyncExternalStore(subscribe, readRaw, () => null)
  // 이번 방문에서 닫은 팝업
  const [closed, setClosed] = useState([])
  if (raw === null) return null

  const hidden = parse(raw)
  const day = today()
  const current = popups.find((p) => !closed.includes(p.id) && hidden[p.id] !== day)
  if (!current) return null

  const close = () => setClosed((c) => [...c, current.id])
  return (
    <PopupDialog
      key={current.id}
      popup={current}
      position={popups.indexOf(current) + 1}
      total={popups.length}
      onClose={close}
      onHideToday={() => {
        hideToday(current.id)
        close()
      }}
    />
  )
}

function PopupDialog({ popup, position, total, onClose, onHideToday }) {
  const closeRef = useRef(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
    }
  }, [onClose])

  const external = popup.link && !popup.link.startsWith('/')
  const linkProps = external ? { href: popup.link, target: '_blank', rel: 'noopener noreferrer' } : { href: popup.link }
  const LinkTag = external ? 'a' : Link
  const image = popup.image && <img className="popup__image" src={popup.image} alt={popup.body ? '' : popup.title} />

  // 상단바의 backdrop-filter가 fixed 요소의 기준이 되어 창이 잘리므로 body에 직접 그립니다. (RecipeDialog와 같음)
  return createPortal(
    <div className="popup-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="popup" role="dialog" aria-modal="true" aria-labelledby={`popup-title-${popup.id}`}>
        {image && (popup.link ? <LinkTag {...linkProps} className="popup__image-link" tabIndex={-1} aria-hidden="true">{image}</LinkTag> : image)}

        <div className="popup__body">
          {total > 1 && (
            <p className="popup__count">
              {position} / {total}
            </p>
          )}
          <h2 id={`popup-title-${popup.id}`}>{popup.title}</h2>
          {popup.body && <p className="popup__text">{popup.body}</p>}
          {popup.link && (
            <LinkTag {...linkProps} className="popup__link" onClick={onClose}>
              {popup.linkLabel || '자세히 보기'}
            </LinkTag>
          )}
        </div>

        <div className="popup__foot">
          <button type="button" onClick={onHideToday}>
            오늘 하루 보지 않기
          </button>
          <button type="button" ref={closeRef} onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
