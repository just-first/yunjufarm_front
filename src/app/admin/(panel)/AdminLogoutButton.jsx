'use client'

import { useState } from 'react'

const LogoutIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
  </svg>
)

const ERROR_MESSAGE = '로그아웃 요청이 실패했어요. 다시 시도해 주세요.'

// 관리자 패널 사이드바의 로그아웃 버튼입니다. 서버 요청이 실제로 성공했을 때만
// /admin/login으로 이동합니다 — 요청 자체가 실패했는데 화면만 로그인 페이지로
// 넘어가면, 쿠키가 지워졌는지 알 수 없는 채로 사용자가 "로그아웃됐다"고 오해할
// 수 있기 때문입니다. 실패하면 제자리에서 오류만 보여주고 다시 누를 수 있게 둡니다.
export default function AdminLogoutButton() {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleClick = async () => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/auth/admin/logout', { method: 'POST' })
      if (!res.ok) {
        setError(ERROR_MESSAGE)
        setSubmitting(false)
        return
      }
      window.location.assign('/admin/login')
    } catch {
      setError(ERROR_MESSAGE)
      setSubmitting(false)
    }
  }

  return (
    <div className="admin-side__logout-wrap">
      <button type="button" className="admin-side__logout" onClick={handleClick} disabled={submitting}>
        <LogoutIcon />
        {submitting ? '로그아웃 중...' : '로그아웃'}
      </button>
      {error && (
        <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#ffb4a3' }}>{error}</p>
      )}
    </div>
  )
}
