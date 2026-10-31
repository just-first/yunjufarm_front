'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from './auth.js'
import { CloseIcon, GoogleIcon, KakaoIcon, LeafMark, MailIcon, NaverIcon } from './Icons.jsx'

const SOCIALS = [
  { id: 'google', label: 'Google로 가입하기', Icon: GoogleIcon },
  { id: 'naver', label: '네이버로 가입하기', Icon: NaverIcon },
  { id: 'kakao', label: '카카오톡으로 가입하기', Icon: KakaoIcon },
]

export default function LoginModal() {
  const { user, login, signup, logout, closeModal, modalView } = useAuth()
  // login | signup | email | account
  const [view, setView] = useState(user ? 'account' : modalView)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
  }

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleLogin = (e) => {
    e.preventDefault()
    const result = login(form)
    if (result.ok) closeModal()
    else setError(result.message)
  }

  const handleSignup = (e) => {
    e.preventDefault()
    if (form.password.length < 6) return setError('비밀번호는 6자 이상 입력해주세요.')
    if (form.password !== form.confirm) return setError('비밀번호가 서로 일치하지 않습니다.')
    const result = signup(form)
    if (result.ok) closeModal()
    else setError(result.message)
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
            <form className="form" onSubmit={handleLogin}>
              <label className="field">
                <span>이메일</span>
                <input name="email" type="email" value={form.email} onChange={update} placeholder="yunju@example.com" required />
              </label>
              <label className="field">
                <span>비밀번호</span>
                <input name="password" type="password" value={form.password} onChange={update} placeholder="비밀번호" required />
              </label>
              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block">
                로그인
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
                  onClick={() => setNotice(`${label.replace('로 가입하기', '')} 간편가입은 API 연동 후 사용할 수 있습니다.`)}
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
                <span>비밀번호</span>
                <input name="password" type="password" value={form.password} onChange={update} placeholder="6자 이상" required />
              </label>
              <label className="field">
                <span>비밀번호 확인</span>
                <input name="confirm" type="password" value={form.confirm} onChange={update} placeholder="비밀번호 재입력" required />
              </label>
              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block">
                가입하기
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
              onClick={() => {
                logout()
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
