'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import ChatPanel from './ChatPanel.jsx'
import { FontSizeFab } from './FontSizeFab.jsx'
import { HeadsetIcon, LettuceIcon } from './Icons.jsx'
import { OPEN_CHAT_EVENT, isSellerPath } from './chat.js'

export default function FloatingButtons() {
  const pathname = usePathname()
  const [chatOpen, setChatOpen] = useState(false)
  // 열면서 시작할 일 { type: 'recommend', at }. at이 바뀌면 열려 있던 창에서도 다시 시작합니다.
  const [chatStart, setChatStart] = useState(null)
  const [lastPath, setLastPath] = useState(pathname)

  // 페이지를 옮기면 창을 닫습니다. 열어둔 채로 따라다니면 화면을 가립니다.
  // effect가 아니라 렌더 중에 고치는 이유: effect로 하면 한 번 그린 뒤 다시
  // 그리게 되어 창이 깜빡입니다. (React 공식 권장 방식)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setChatOpen(false)
  }

  // Esc로 닫기 — 떠 있는 창에서 흔히 기대하는 동작입니다.
  useEffect(() => {
    if (!chatOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setChatOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chatOpen])

  useEffect(() => {
    const onOpen = (e) => {
      if (e.detail?.start) setChatStart({ type: e.detail.start, at: Date.now() })
      setChatOpen(true)
    }
    window.addEventListener(OPEN_CHAT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen)
  }, [])

  // 판매자 센터에는 손님용 상담 버튼을 띄우지 않습니다. 모바일에서 입력칸·고정 바를 가립니다.
  // 글자 크기 버튼은 어르신 판매자에게도 필요해 이것만 남깁니다.
  if (isSellerPath(pathname)) {
    return (
      <div className="floating floating--solo">
        <FontSizeFab key={pathname} />
      </div>
    )
  }

  return (
    <>
      {chatOpen && <ChatPanel start={chatStart} onClose={() => setChatOpen(false)} />}

      <div className={`floating ${chatOpen ? 'is-chat-open' : ''}`}>
        {/* 페이지를 옮기면 펼친 글자 크기 창도 닫히도록 key로 새로 그립니다. */}
        <FontSizeFab key={pathname} />
        <Link
          href="/support"
          className={`fab fab--support ${pathname === '/support' ? 'is-current' : ''}`}
          aria-label="고객센터"
        >
          <HeadsetIcon />
          <span className="fab__tip">고객센터</span>
        </Link>
        <button
          type="button"
          className={`fab fab--chat ${chatOpen ? 'is-current' : ''}`}
          onClick={() => setChatOpen((open) => !open)}
          aria-label={chatOpen ? '상추봇 닫기' : '상추봇 열기'}
          aria-expanded={chatOpen}
        >
          <LettuceIcon />
          <span className="fab__tip">상추봇</span>
        </button>
      </div>
    </>
  )
}
