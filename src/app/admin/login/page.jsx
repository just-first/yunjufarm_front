'use client'

import { useEffect, useState } from 'react'
import { LeafMark } from '@/components/Icons.jsx'
import { KEEP_LOGIN_COOKIE, KEEP_LOGIN_MAX_AGE } from '@/lib/auth/keepLogin.js'

// 관리자 전용 로그인 화면입니다. (panel) 보호 레이아웃 밖(src/app/admin/login/)에 둬서
// 관리자 권한이 없어도 이 화면 자체는 열 수 있게 합니다 — 로그인은 여기서 하고 나서야
// (panel) 아래로 들어갈 수 있습니다.
//
// 일반 회원 로그인(LoginModal.jsx)과 달리 Supabase 클라이언트를 전혀 쓰지 않습니다 —
// POST /api/auth/admin/login만 부르고, 그 응답이 심어주는 HttpOnly 쿠키로 로그인 상태가
// 정해집니다. 토큰을 이 화면이 직접 받거나 저장하는 부분은 없습니다.

const DEFAULT_ERROR = '아이디 또는 비밀번호가 일치하지 않습니다.'

// "로그인 상태 유지" 표시 쿠키(yj_keep). 로그인 요청 전에 남겨 두면 서버가 관리자 세션 쿠키에 만료일을 붙여
// 브라우저를 껐다 켜도 로그인이 유지됩니다. 체크하지 않으면 브라우저를 닫을 때 로그아웃됩니다. (src/lib/auth/keepLogin.js)
const readKeep = () => document.cookie.split(';').some((c) => c.trim() === `${KEEP_LOGIN_COOKIE}=1`)
const writeKeep = (keep) => {
  document.cookie = `${KEEP_LOGIN_COOKIE}=${keep ? '1' : ''}; Path=/; Max-Age=${keep ? KEEP_LOGIN_MAX_AGE : 0}; SameSite=Lax`
}

export default function AdminLoginPage() {
  const [form, setForm] = useState({ login_id: '', password: '' })
  // 2단계 인증을 켠 계정이면 서버가 mfaRequired로 답합니다. 그때부터 6자리 코드 칸을 보여 줍니다.
  const [mfa, setMfa] = useState(false)
  const [code, setCode] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [keep, setKeep] = useState(false)

  // 지난번 선택을 기본값으로 (서버 렌더링 때는 쿠키를 못 읽으니 화면이 뜬 뒤에 읽습니다)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setKeep(readKeep())
  }, [])

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)

    try {
      writeKeep(keep)
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mfa ? { ...form, code } : form),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        if (data.mfaRequired) {
          setMfa(true)
          setCode('')
        }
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

          {mfa && (
            <label className="field">
              <span>인증 앱 코드</span>
              <input
                name="code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6자리 숫자"
                required
                autoFocus
              />
            </label>
          )}

          <label className="form__keep">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            로그인 상태 유지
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
