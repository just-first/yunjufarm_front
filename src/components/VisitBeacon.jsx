'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

// 손님 화면이 바뀔 때마다 방문 기록을 한 번 보냅니다. (src/app/api/visit/route.js → 관리자 대시보드 '방문자')
// sendBeacon은 화면을 막지 않고, 페이지를 떠나는 중에도 보내집니다. 쿠키·저장소는 쓰지 않습니다.
// 관리자·생산자 센터는 손님 방문이 아니라 보내지 않습니다(서버도 한 번 더 거릅니다).

let lastPath = null // 개발 모드(StrictMode)에서 effect가 두 번 돌아도 한 번만 보내게 기억합니다.
let firstSent = false // 다른 사이트에서 들어온 주소(referrer)는 첫 화면에서만 의미가 있습니다.

export default function VisitBeacon() {
  const pathname = usePathname()

  useEffect(() => {
    if (!pathname || pathname === lastPath || /^\/(admin|seller)(\/|$)/.test(pathname)) return
    lastPath = pathname
    // 첫 화면에서만: 들어온 사이트 주소와, 링크에 붙은 utm_source(예: 인스타그램 소개 링크 ?utm_source=instagram)
    const utm = firstSent ? undefined : new URLSearchParams(window.location.search).get('utm_source') || undefined
    const body = JSON.stringify({ path: pathname, ref: firstSent ? undefined : document.referrer || undefined, utm })
    firstSent = true
    try {
      if (!navigator.sendBeacon?.('/api/visit', body)) {
        fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => {})
      }
    } catch {
      // 방문 기록은 손님 화면에 영향을 주지 않습니다.
    }
  }, [pathname])

  return null
}
