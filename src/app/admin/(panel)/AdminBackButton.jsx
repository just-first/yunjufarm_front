'use client'

import { usePathname, useRouter } from 'next/navigation'

// 관리자 화면 맨 위 '뒤로' 버튼. 바로 전 화면으로 돌아가고, 전 화면이 없으면(주소로 바로 들어온 경우) 대시보드로 갑니다.
export default function AdminBackButton() {
  const router = useRouter()
  const pathname = usePathname()

  const back = () => {
    // 다른 사이트에서 들어왔거나 새 탭으로 열었으면 history가 1칸뿐입니다.
    const cameFromHere = document.referrer && new URL(document.referrer).origin === window.location.origin
    if (window.history.length > 1 && cameFromHere) router.back()
    else router.push(pathname === '/admin' ? '/' : '/admin')
  }

  return (
    <button type="button" className="admin-back" onClick={back}>
      <span className="admin-back__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
      </span>
      이전 화면
    </button>
  )
}
