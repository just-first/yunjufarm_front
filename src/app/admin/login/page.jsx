'use client'

import { useState } from 'react'
import { LeafMark } from '@/components/Icons.jsx'

// 관리자 전용 로그인 화면입니다. (panel) 보호 레이아웃 밖(src/app/admin/login/)에 둬서
// 관리자 권한이 없어도 이 화면 자체는 열 수 있게 합니다 — 로그인은 여기서 하고 나서야
// (panel) 아래로 들어갈 수 있습니다.
//
// 일반 회원 로그인(LoginModal.jsx)과 달리 Supabase 클라이언트를 전혀 쓰지 않습니다 —
// POST /api/auth/admin/login만 부르고, 그 응답이 심어주는 HttpOnly 쿠키로 로그인 상태가
// 정해집니다. 토큰을 이 화면이 직접 받거나 저장하는 부분은 없습니다.

const DEFAULT_ERROR = '아이디 또는 비밀번호가 일치하지 않습니다.'

export default function AdminLoginPage() {
  const [form, setForm] = useState({ login_id: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)

    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? DEFAULT_ERROR)
        setSubmitting(false)
        return
      }
      // 서버가 쿠키를 이미 심었으니, (panel) 레이아웃이 그 쿠키로 다시 판단하도록
      // 전체 새로고침으로 이동합니다(클라이언트 라우터 캐시에 기대지 않습니다).
      window.location.assign('/admin')
    } catch {
      setError(DEFAULT_ERROR)
      setSubmitting(false)
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login__card">
        <div className="admin-login__brand">
          <LeafMark className="logo__mark" />
          윤주 관리자
        </div>
        <h1 className="admin-login__title">관리자 로그인</h1>

        <form className="form" onSubmit={handleSubmit}>
          <label className="field">
            <span>관리자 아이디</span>
            <input
              name="login_id"
              value={form.login_id}
              onChange={update}
              autoComplete="username"
              placeholder="영문 소문자·숫자·밑줄 4~20자"
              maxLength={20}
              required
            />
          </label>

          <label className="field">
            <span>비밀번호</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={update}
                autoComplete="current-password"
                placeholder="비밀번호"
                required
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="admin-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
              >
                {showPassword ? '숨기기' : '보기'}
              </button>
            </div>
          </label>

          {error && <p className="form__error">{error}</p>}

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? '로그인 중...' : '로그인'}
          </button>
        </form>
      </div>
    </div>
  )
}
