'use client'

import { usePathname } from 'next/navigation'
import { FontSizeFab } from './FontSizeFab.jsx'

// 관리자 화면(/admin)에는 쇼핑몰 상단바·푸터·플로팅 버튼을 띄우지 않습니다. 글자 크기 버튼만 둡니다.
export default function SiteChrome({ header, footer, children }) {
  const pathname = usePathname()
  if (pathname.startsWith('/admin')) {
    return (
      <>
        {children}
        <div className="floating floating--solo">
          <FontSizeFab key={pathname} />
        </div>
      </>
    )
  }

  return (
    <>
      {header}
      {/* main--shop: 손님 화면 표시. 화면 전체가 좌우로 밀리지 않게 자릅니다. 생산자 센터는 넓은 표가 있어 뺍니다. */}
      <main className={pathname.startsWith('/seller') ? 'main' : 'main main--shop'}>{children}</main>
      {footer}
    </>
  )
}
