'use client'

import { useEffect, useRef } from 'react'

// 화면 효과(moment) 하나를 구간에 붙입니다. 효과 코드는 public/assets/moments/ 의 키트 파일 그대로이고
// (taste-skill moments.js · lib.js · <id>/moment.js·css), 여기서는 그 로더의 mount()만 부릅니다.
// 스크립트가 없거나 실패하거나 '움직임 줄이기'를 켠 손님에게는 글이 그대로(끝난 모습) 보입니다.
const LOADER = '/assets/moments/moments.js'

export default function Moment({ moment, as: Tag = 'section', children, ...rest }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    let alive = true
    import(/* webpackIgnore: true */ LOADER)
      .then((m) => alive && el && m.mount(el))
      .catch(() => {})
    return () => {
      alive = false
      // 개발 모드의 두 번 실행(StrictMode)에서는 요소가 그대로 남아 있으니 지우지 않고, 정말 사라졌을 때만 정리합니다.
      setTimeout(() => {
        if (el && !el.isConnected) el.__moment?.destroy?.()
      }, 0)
    }
  }, [])

  return (
    <Tag ref={ref} data-moment={moment} {...rest}>
      {children}
    </Tag>
  )
}
