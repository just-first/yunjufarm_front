'use client'

import { usePathname } from 'next/navigation'

// 관리자 화면(/admin)에는 쇼핑몰 상단바·푸터·플로팅 버튼을 띄우지 않습니다.
export default function SiteChrome({ header, footer, children }) {
  const pathname = usePathname()
  if (pathname.startsWith('/admin')) return children

  return (
    <>
      {header}
      <main className="main">{children}</main>
      {footer}
    </>
  )
}
