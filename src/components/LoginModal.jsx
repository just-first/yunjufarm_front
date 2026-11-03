'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from './auth.js'
import { CloseIcon, GoogleIcon, KakaoIcon, LeafMark, MailIcon, NaverIcon } from './Icons.jsx'
import { isValidUsername } from '@/lib/auth/username.js'

// 아이디 중복 확인(/api/auth/username/check) 상태별 안내 문구입니다.
const USERNAME_HINTS = {
  invalid: { text: '영문 소문자·숫자·밑줄 4~20자로 입력해주세요.', tone: 'error' },
  checking: { text: '확인 중...', tone: 'muted' },
  available: { text: '사용할 수 있는 아이디예요.', tone: 'ok' },
  taken: { text: '이미 사용 중인 아이디예요.', tone: 'error' },
  unavailable: { text: '지금은 중복 확인을 할 수 없어요. 그대로 가입하면 가입 시 다시 확인해요.', tone: 'muted' },
  error: { text: '중복 확인에 실패했어요. 잠시 후 다시 시도해주세요.', tone: 'error' },
}
const USERNAME_HINT_COLOR = { error: '#b5452f', ok: 'var(--forest)', muted: 'var(--ink)' }

const SOCIALS = [
  { id: 'google', label: 'Google로 가입하기', Icon: GoogleIcon },
  { id: 'naver', label: '네이버로 가입하기', Icon: NaverIcon },
  { id: 'kakao', label: '카카오톡으로 가입하기', Icon: KakaoIcon },
]

export default function LoginModal() {
  const { user, login, signup, logout, closeModal, modalView, loginWithGoogle, oauthError, clearOauthError } = useAuth()
  // login | signup | email | account
  const [view, setView] = useState(user ? 'account' : modalView)
  const [form, setForm] = useState({ name: '', email: '', username: '', password: '', confirm: '' })
  const [error, setError] = useState(oauthError ?? '')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // idle | invalid | checking | available | taken | unavailable | error
  const [usernameCheck, setUsernameCheck] = useState('idle')

  // 회원가입 화면에서 아이디를 입력하는 동안 중복 여부를 미리 확인합니다(최종 확인은 가입 시 DB가 합니다).
  useEffect(() => {
    if (view !== 'email') return
    const value = form.username.trim().toLowerCase()
    if (!value) {
      // oxlint-disable-next-line react/set-state-in-effect
      setUsernameCheck('idle')
      return
    }
    if (!isValidUsername(value)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setUsernameCheck('invalid')
      return
    }
    // oxlint-disable-next-line react/set-state-in-effect
    setUsernameCheck('checking')
    let active = true
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/auth/username/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: value }),
        })
        const data = await res.json().catch(() => ({}))
        if (!active) return
        if (!res.ok) return setUsernameCheck(res.status === 503 ? 'unavailable' : 'error')
        setUsernameCheck(data.available ? 'available' : 'taken')
      } catch {
        if (active) setUsernameCheck('error')
      }
    }, 400)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [form.username, view])

  // Google 로그인 화면에서 취소/실패하고 돌아왔을 때 AuthContext가 들고 있는 안내 메시지를 보여줍니다.
  useEffect(() => {
    if (!oauthError) return
    // oxlint-disable-next-line react/set-state-in-effect
    setView('login')
    // oxlint-disable-next-line react/set-state-in-effect
    setError(oauthError)
    clearOauthError()
  }, [oauthError, clearOauthError])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeModal()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [closeModal])

  const go = (next) => {
    setView(next)
    setError('')
    setNotice('')
    setUsernameCheck('idle')
  }

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const result = await login(form)
    setSubmitting(false)
    if (result.ok) closeModal()
    else setError(result.message)
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    if (form.username.trim() && usernameCheck === 'invalid') return setError('아이디는 영문 소문자·숫자·밑줄 4~20자로 입력해주세요.')
    if (usernameCheck === 'taken') return setError('이미 사용 중인 아이디예요. 다른 아이디를 입력해주세요.')
    if (form.password.length < 6) return setError('비밀번호는 6자 이상 입력해주세요.')
    if (form.password !== form.confirm) return setError('비밀번호가 서로 일치하지 않습니다.')
    setError('')
    setSubmitting(true)
    const result = await signup(form)
    setSubmitting(false)
    if (!result.ok) return setError(result.message)
    if (result.needsEmailConfirmation) return setNotice(result.message)
    closeModal()
  }

  const handleGoogleAuth = async () => {
    setError('')
    setNotice('')
    setSubmitting(true)
    const result = await loginWithGoogle()
    setSubmitting(false)
    // 성공하면 Google 화면으로 이동하므로, 여기서는 즉시 실패했을 때만 안내합니다.
    if (!result.ok) setError(result.message)
  }

  const titles = {
    login: '로그인',
    signup: '회원가입',
    email: '이메일로 가입하기',
    account: '내 계정',
  }

  // 상단바의 backdrop-filter가 fixed 요소의 기준이 되어 모달이 잘리므로 body에 직접 렌더링합니다.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeModal()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="modal__close" onClick={closeModal} aria-label="닫기">
          <CloseIcon />
        </button>

        <div className="modal__head">
          <LeafMark className="modal__mark" />
          <h2 id="auth-title">{titles[view]}</h2>
          {view === 'login' && <p>윤주의 싱싱한 로컬푸드를 만나보세요</p>}
          {view === 'signup' && <p>편한 방법으로 간편하게 가입하세요</p>}
        </div>

        {view === 'login' && (
          <>
            <button
              type="button"
              className="social-btn social-btn--google btn--block"
              onClick={handleGoogleAuth}
              disabled={submitting}
            >
              <GoogleIcon className="social-btn__icon" />
              Google로 로그인
            </button>
            <div className="modal__divider">
              <span>또는 이메일로 로그인</span>
            </div>
            <form className="form" onSubmit={handleLogin}>
              <label className="field">
                <span>이메일 또는 아이디</span>
                <input
                  name="email"
                  type="text"
                  autoComplete="username"
                  value={form.email}
                  onChange={update}
                  placeholder="yunju@example.com 또는 아이디"
                  required
                />
              </label>
              <label className="field">
                <span>비밀번호</span>
                <input name="password" type="password" value={form.password} onChange={update} placeholder="비밀번호" required />
              </label>
              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '로그인 중...' : '로그인'}
              </button>
            </form>
            <div className="modal__divider">
              <span>아직 회원이 아니신가요?</span>
            </div>
            <button type="button" className="btn btn--outline btn--block" onClick={() => go('signup')}>
              회원가입
            </button>
          </>
        )}

        {view === 'signup' && (
          <>
            <div className="social-list">
              {SOCIALS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`social-btn social-btn--${id}`}
                  disabled={id === 'google' && submitting}
                  onClick={
                    id === 'google'
                      ? handleGoogleAuth
                      : () => setNotice(`${label.replace('로 가입하기', '')} 간편가입은 API 연동 후 사용할 수 있습니다.`)
                  }
                >
                  <Icon className="social-btn__icon" />
                  {label}
                </button>
              ))}
              <button type="button" className="social-btn social-btn--email" onClick={() => go('email')}>
                <MailIcon className="social-btn__icon" />
                이메일로 가입하기
              </button>
            </div>
            {error && <p className="form__error">{error}</p>}
            {notice && <p className="form__notice">{notice}</p>}
            <button type="button" className="link-btn" onClick={() => go('login')}>
              ← 로그인으로 돌아가기
            </button>
          </>
        )}

        {view === 'email' && (
          <>
            <form className="form" onSubmit={handleSignup}>
              <label className="field">
                <span>이름</span>
                <input name="name" value={form.name} onChange={update} placeholder="홍길동" required />
              </label>
              <label className="field">
                <span>이메일</span>
                <input name="email" type="email" value={form.email} onChange={update} placeholder="yunju@example.com" required />
              </label>
              <label className="field">
                <span>아이디 (선택)</span>
                <input
                  name="username"
                  value={form.username}
                  onChange={update}
                  placeholder="영문 소문자·숫자·밑줄 4~20자"
                  autoComplete="username"
                  maxLength={20}
                />
                {usernameCheck !== 'idle' && (
                  <span style={{ fontSize: '0.82rem', color: USERNAME_HINT_COLOR[USERNAME_HINTS[usernameCheck].tone] }}>
                    {USERNAME_HINTS[usernameCheck].text}
                  </span>
                )}
              </label>
              <label className="field">
                <span>비밀번호</span>
                <input name="password" type="password" value={form.password} onChange={update} placeholder="6자 이상" required />
              </label>
              <label className="field">
                <span>비밀번호 확인</span>
                <input name="confirm" type="password" value={form.confirm} onChange={update} placeholder="비밀번호 재입력" required />
              </label>
              {error && <p className="form__error">{error}</p>}
              {notice && <p className="form__notice">{notice}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '가입 처리 중...' : '가입하기'}
              </button>
            </form>
            <button type="button" className="link-btn" onClick={() => go('signup')}>
              ← 다른 방법으로 가입하기
            </button>
          </>
        )}

        {view === 'account' && user && (
          <div className="account">
            <p className="account__name">{user.name}님, 반가워요!</p>
            <p className="account__email">{user.email}</p>
            <button
              type="button"
              className="btn btn--outline btn--block"
              onClick={async () => {
                await logout()
                closeModal()
              }}
            >
              로그아웃
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
