'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { FONT_SIZE_BOOT, FONT_SIZE_EVENT, FONT_SIZE_KEY } from './fontSize.js'

// 손님이 고른 글자 크기를 첫 화면부터 적용하는 짧은 스크립트(layout.jsx <head>)입니다.
//
// 보통은 서버 HTML에 든 <script>가 화면을 그리기 전에 실행되고, 브라우저는 그 HTML을 이어받기만(hydrate) 합니다.
// 그런데 없는 상품·정책(404)처럼 Next가 화면 전체를 브라우저에서 새로 그리는 경우에는 React가 <script>를
// 직접 만들게 되고, 그 스크립트는 실행되지 않은 채 "Encountered a script tag" 경고만 냅니다.
// 그래서 서버 HTML을 이어받을 때만 <script>를 두고, 새로 그릴 때는 아래 effect로 같은 일을 합니다.

const noop = () => () => {}

export default function FontSizeBoot() {
  // 이어받는 중(서버 값 true)인지, 브라우저에서 새로 그리는지(false) 구분합니다.
  const fromServer = useSyncExternalStore(noop, () => false, () => true)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FONT_SIZE_KEY)
      if ((saved === 'large' || saved === 'xlarge') && document.documentElement.dataset.fontSize !== saved) {
        document.documentElement.dataset.fontSize = saved
        window.dispatchEvent(new Event(FONT_SIZE_EVENT)) // 글자 크기 버튼(FontSizeFab)도 바뀐 값을 보게 합니다
      }
    } catch {
      // 저장소를 못 읽으면 기본 크기로 둡니다.
    }
  }, [])

  return fromServer ? <script dangerouslySetInnerHTML={{ __html: FONT_SIZE_BOOT }} /> : null
}
