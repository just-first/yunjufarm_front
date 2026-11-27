'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useAuth } from './auth.js'
import { isKeepLogin } from '@/lib/db/supabaseClient.js'
import { CloseIcon, GoogleIcon, LeafMark, NaverIcon } from './Icons.jsx'

// 회원은 이메일 + 비밀번호로 가입하고, 이메일 인증을 마쳐야 로그인할 수 있습니다.
// 네이버 버튼은 NEXT_PUBLIC_NAVER_CLIENT_ID가 있을 때만 보입니다. (src/lib/auth/naver.js)
const NAVER_ON = Boolean(process.env.NEXT_PUBLIC_NAVER_CLIENT_ID)

// Google·네이버는 로그인 화면에만 둡니다. 처음 누르면 계정이 만들어지고, 동의 기록이 없으니 바로 동의 화면('agree')이 뜹니다.
// 동의하지 않고 닫으면 로그아웃합니다. 아이디 로그인은 관리자만 씁니다(로그인 칸에 '@' 없이 넣으면 관리자 아이디로 시도).

// 가입 동의 항목. doc이 있는 항목은 본문을 policies 테이블(관리자 → 콘텐츠 관리 → 정책 페이지)에서 읽어옵니다.
const AGREEMENTS = [
  { kind: 'terms', label: '이용약관 동의', required: true, doc: true },
  { kind: 'privacy', label: '개인정보 수집·이용 동의', required: true, doc: true },
  { kind: 'age14', label: '만 14세 이상입니다', required: true, doc: false },
  { kind: 'marketing', label: '마케팅 정보 수신 동의 (이메일)', required: false, doc: true },
]
const DOC_KINDS = AGREEMENTS.filter((a) => a.doc).map((a) => a.kind)
const NO_AGREEMENTS = Object.fromEntries(AGREEMENTS.map((a) => [a.kind, false]))

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

const TITLES = {
  login: '로그인',
  signup: '회원가입',
  agree: '약관 동의',
  sent: '인증 메일을 보냈어요',
  forgot: '비밀번호 찾기',
  mfa: '2단계 인증',
}

// 가입 화면과 동의 화면('agree')이 함께 쓰는 동의 목록입니다.
function Agreements({ agreed, setAgreed, policies }) {
  const [opened, setOpened] = useState(null)
  const allAgreed = AGREEMENTS.every((a) => agreed[a.kind])
  const toggleAll = () => setAgreed(Object.fromEntries(AGREEMENTS.map((a) => [a.kind, !allAgreed])))
  const toggle = (kind) => setAgreed({ ...agreed, [kind]: !agreed[kind] })

  return (
    <fieldset className="agree">
      <legend className="sr-only">약관 동의</legend>
      <label className="agree__row agree__row--all">
        <input type="checkbox" checked={allAgreed} onChange={toggleAll} />
        <span>전체 동의</span>
      </label>
      {AGREEMENTS.map((a) => (
        <div key={a.kind}>
          <div className="agree__row">
            <label>
              <input type="checkbox" checked={agreed[a.kind]} onChange={() => toggle(a.kind)} />
              <span>
                <em className={a.required ? 'agree__req' : 'agree__opt'}>{a.required ? '[필수]' : '[선택]'}</em> {a.label}
              </span>
            </label>
            {a.doc && (
              <button
                type="button"
                className="agree__view"
                aria-expanded={opened === a.kind}
                onClick={() => setOpened(opened === a.kind ? null : a.kind)}
              >
                {opened === a.kind ? '닫기' : '보기'}
              </button>
            )}
          </div>
          {opened === a.kind && (
            <div className="agree__doc">
              {policies === undefined
                ? '불러오는 중...'
                : policies === null
                  ? '내용을 불러오지 못했어요. 잠시 후 다시 열어주세요.'
                  : (policies[a.kind]?.body ?? '아직 등록된 내용이 없어요.')}
            </div>
          )}
        </div>
      ))}
    </fieldset>
  )
}

export default function LoginModal() {
  const {
    user,
    login,
    signup,
    logout,
    closeModal,
    modalView,
    loginWithGoogle,
    loginWithNaver,
    oauthError,
    clearOauthError,
    resendConfirmation,
    requestPasswordReset,
    saveConsents,
    mfaPending,
    verifyMfa,
    cancelMfa,
    nextPath,
  } = useAuth()
  const router = useRouter()
  // login | signup | agree | sent | forgot | mfa  (예전 'email' 화면은 signup으로 합쳤습니다)
  const [view, setView] = useState(
    mfaPending ? 'mfa' : user?.needsConsent ? 'agree' : modalView === 'email' ? 'signup' : modalView,
  )
  // 2단계 인증 화면의 6자리 코드
  const [code, setCode] = useState('')
  // 로그인한 채로 연 비밀번호 찾기(마이페이지 → 계정 관리)는 본인 이메일을 미리 채웁니다.
  const [form, setForm] = useState({ name: '', email: user?.email ?? '', password: '', confirm: '' })
  // "로그인 상태 유지" — 지난번 선택을 기본값으로 씁니다. (src/lib/auth/keepLogin.js)
  const [keep, setKeep] = useState(isKeepLogin)
  const [agreed, setAgreed] = useState(NO_AGREEMENTS)
  // undefined = 불러오는 중, null = 불러오기 실패, 객체 = { terms: {version, body} | null, ... }
  const [policies, setPolicies] = useState(undefined)
  const [error, setError] = useState(oauthError ?? '')
  const [notice, setNotice] = useState('')
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const needsConsent = Boolean(user?.needsConsent)

  // 창이 열린 채로 동의 기록 없는 계정이 로그인하면 동의 화면으로 넘어갑니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (needsConsent) setView('agree')
  }, [needsConsent])

  // 2단계 인증을 켠 계정이 비밀번호(또는 구글·네이버)를 통과하면 코드 입력 화면으로 넘어갑니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (mfaPending) setView('mfa')
  }, [mfaPending])

  // 동의 화면에서는 동의 없이 창만 닫고 쇼핑을 이어가지 못하게, 닫으면 로그아웃합니다.
  // 코드 입력 화면도 같습니다 — 닫으면 비밀번호까지만 확인한 세션을 지웁니다.
  const dismiss = async () => {
    if (view === 'agree' && needsConsent) await logout()
    if (view === 'mfa' && mfaPending) await cancelMfa()
    closeModal()
  }

  // 가입·동의 화면을 처음 열 때 동의 문서를 DB에서 한 번 읽어옵니다.
  useEffect(() => {
    if ((view !== 'signup' && view !== 'agree') || policies !== undefined) return
    let active = true
    fetch(`/api/policies?kinds=${DOC_KINDS.join(',')}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => active && setPolicies(data.policies ?? {}))
      .catch(() => active && setPolicies(null))
    return () => {
      active = false
    }
  }, [view, policies])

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
    const onKey = (e) => e.key === 'Escape' && dismiss()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  })

  const go = (next) => {
    setView(next)
    setError('')
    setNotice('')
    setUnconfirmed(false)
  }

  // 로그인 칸 입력이 바뀌면 위 말풍선(setCustomValidity)을 지워야 다시 제출할 수 있습니다.
  const loginIdRef = useRef(null)
  const update = (e) => {
    loginIdRef.current?.setCustomValidity('')
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  // 필수 동의가 빠졌으면 안내 문구, 다 됐으면 null
  const missingAgreement = () => {
    const missing = AGREEMENTS.find((a) => a.required && !agreed[a.kind])
    return missing ? `필수 항목(${missing.label})에 동의해주세요.` : null
  }
  // 동의한 문서 버전을 함께 남깁니다. 아직 등록된 문서가 없으면 version은 null입니다.
  const consentRecords = () =>
    AGREEMENTS.map((a) => ({ kind: a.kind, agreed: agreed[a.kind], version: policies?.[a.kind]?.version ?? null }))

  // 로그인이 필요한 화면에서 넘어왔으면 그 화면으로 돌려보냅니다(closeModal이 nextPath를 지우므로 먼저 챙깁니다).
  const finishLogin = () => {
    const target = nextPath
    closeModal()
    if (target) router.push(target)
  }

  const handleMfa = async (e) => {
    e.preventDefault()
    const digits = code.replace(/\s/g, '')
    if (!/^\d{6}$/.test(digits)) return setError('인증 앱에 표시된 6자리 숫자를 입력해주세요.')
    setError('')
    setSubmitting(true)
    const result = await verifyMfa(digits)
    setSubmitting(false)
    if (result.ok) return finishLogin()
    setCode('')
    setError(result.message)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    const result = await login({ email: form.email, password: form.password, keep })
    setSubmitting(false)
    if (result.ok) return finishLogin()
    if (result.mfa) return go('mfa')
    if (result.notEmail) {
      // 관리자 아이디 로그인이 실패하면 브라우저의 이메일 형식 안내와 같은 말풍선을 띄웁니다.
      const input = loginIdRef.current
      input?.setCustomValidity(`이메일 주소에 '@'를 포함해 주세요. '${form.email}'에 '@'가 없습니다.`)
      input?.reportValidity()
      return
    }
    setError(result.message)
    setUnconfirmed(Boolean(result.notConfirmed))
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    if (!PASSWORD_RULE.test(form.password)) return setError('비밀번호는 영문과 숫자를 섞어 8자 이상 입력해주세요.')
    if (form.password !== form.confirm) return setError('비밀번호가 서로 일치하지 않습니다.')
    const missing = missingAgreement()
    if (missing) return setError(missing)
    setError('')
    setSubmitting(true)
    const result = await signup({ name: form.name, email: form.email, password: form.password, consents: consentRecords() })
    setSubmitting(false)
    if (!result.ok) return setError(result.message)
    if (result.needsEmailConfirmation) return go('sent')
    closeModal()
  }

  const handleAgree = async (e) => {
    e.preventDefault()
    const missing = missingAgreement()
    if (missing) return setError(missing)
    setError('')
    setSubmitting(true)
    const result = await saveConsents(consentRecords())
    setSubmitting(false)
    if (result.ok) closeModal()
    else setError(result.message)
  }

  const handleResend = async () => {
    setError('')
    setNotice('')
    setSubmitting(true)
    const result = await resendConfirmation(form.email)
    setSubmitting(false)
    if (result.ok) setNotice('인증 메일을 다시 보냈어요. 받은편지함과 스팸함을 확인해주세요.')
    else setError(result.message)
  }

  const handleForgot = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    const result = await requestPasswordReset(form.email)
    setSubmitting(false)
    if (result.ok) setNotice('가입된 이메일이라면 비밀번호 재설정 링크를 보냈어요. 메일함을 확인해주세요.')
    else setError(result.message)
  }

  const handleGoogleAuth = async () => {
    setError('')
    setNotice('')
    setSubmitting(true)
    const result = await loginWithGoogle({ keep })
    setSubmitting(false)
    // 성공하면 Google 화면으로 이동하므로, 여기서는 즉시 실패했을 때만 안내합니다.
    if (!result.ok) setError(result.message)
  }

  const emailField = (
    <label className="field">
      <span>이메일</span>
      <input
        name="email"
        type="email"
        autoComplete="email"
        value={form.email}
        onChange={update}
        placeholder="yunju@example.com"
        required
      />
    </label>
  )

  // 상단바의 backdrop-filter가 fixed 요소의 기준이 되어 모달이 잘리므로 body에 직접 렌더링합니다.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && dismiss()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="modal__close" onClick={dismiss} aria-label="닫기">
          <CloseIcon />
        </button>

        <div className="modal__head">
          <LeafMark className="modal__mark" />
          <h2 id="auth-title">{TITLES[view]}</h2>
          {view === 'login' && <p>윤주의 싱싱한 로컬푸드를 만나보세요</p>}
          {view === 'signup' && <p>이메일로 가입하고 인증 메일을 확인해주세요</p>}
          {view === 'forgot' && <p>가입한 이메일로 재설정 링크를 보내드려요</p>}
          {view === 'agree' && <p>윤주팜을 이용하려면 아래 약관에 동의해주세요</p>}
          {view === 'mfa' && <p>이 계정은 2단계 인증을 켜 두었어요</p>}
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
            {NAVER_ON && (
              <button
                type="button"
                className="social-btn social-btn--naver btn--block"
                onClick={() => loginWithNaver({ keep })}
                disabled={submitting}
              >
                <NaverIcon className="social-btn__icon" />
                네이버로 로그인
              </button>
            )}
            <div className="modal__divider">
              <span>또는 이메일로 로그인</span>
            </div>
            <form className="form" onSubmit={handleLogin}>
              {/* type="email"이면 관리자 아이디를 브라우저가 막으므로 text로 받습니다. '@' 검사는 handleLogin이 대신 합니다. */}
              <label className="field">
                <span>이메일</span>
                <input
                  ref={loginIdRef}
                  name="email"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.email}
                  onChange={update}
                  placeholder="yunju@example.com"
                  required
                />
              </label>
              <label className="field">
                <span>비밀번호</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={form.password}
                  onChange={update}
                  placeholder="비밀번호"
                  required
                />
              </label>
              <div className="form__options">
                <label className="form__keep">
                  <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                  로그인 상태 유지
                </label>
                <button type="button" className="form__aside" onClick={() => go('forgot')}>
                  비밀번호를 잊으셨나요?
                </button>
              </div>
              {error && <p className="form__error">{error}</p>}
              {unconfirmed && (
                <button type="button" className="btn btn--outline btn--block" onClick={handleResend} disabled={submitting}>
                  인증 메일 다시 보내기
                </button>
              )}
              {notice && <p className="form__notice">{notice}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '로그인 중...' : '로그인'}
              </button>
            </form>
            <div className="modal__divider">
              <span>아직 회원이 아니신가요?</span>
            </div>
            <button type="button" className="btn btn--outline btn--block" onClick={() => go('signup')}>
              이메일로 회원가입
            </button>
          </>
        )}

        {view === 'signup' && (
          <>
            <form className="form" onSubmit={handleSignup}>
              <label className="field">
                <span>이름</span>
                <input name="name" autoComplete="name" value={form.name} onChange={update} placeholder="홍길동" required />
              </label>
              {emailField}
              <label className="field">
                <span>비밀번호</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={update}
                  placeholder="영문·숫자 포함 8자 이상"
                  required
                />
              </label>
              <label className="field">
                <span>비밀번호 확인</span>
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={form.confirm}
                  onChange={update}
                  placeholder="비밀번호 재입력"
                  required
                />
              </label>

              <Agreements agreed={agreed} setAgreed={setAgreed} policies={policies} />

              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '가입 처리 중...' : '가입하기'}
              </button>
            </form>
            <button type="button" className="link-btn" onClick={() => go('login')}>
              ← 로그인으로 돌아가기
            </button>
          </>
        )}

        {view === 'agree' && user && (
          <>
            <form className="form" onSubmit={handleAgree}>
              <p className="account__email">{user.email}</p>
              <Agreements agreed={agreed} setAgreed={setAgreed} policies={policies} />
              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '저장 중...' : '동의하고 시작하기'}
              </button>
            </form>
            <button type="button" className="link-btn" onClick={dismiss}>
              동의하지 않고 나가기 (로그아웃)
            </button>
          </>
        )}

        {view === 'sent' && (
          <div className="account">
            <p className="account__email">{form.email}</p>
            <p>메일의 인증 링크를 누르면 가입이 끝나요. 메일이 보이지 않으면 스팸함도 확인해주세요.</p>
            {error && <p className="form__error">{error}</p>}
            {notice && <p className="form__notice">{notice}</p>}
            <button type="button" className="btn btn--outline btn--block" onClick={handleResend} disabled={submitting}>
              인증 메일 다시 보내기
            </button>
            <button type="button" className="link-btn" onClick={() => go('login')}>
              ← 로그인으로 돌아가기
            </button>
          </div>
        )}

        {view === 'mfa' && mfaPending && (
          <>
            <form className="form" onSubmit={handleMfa}>
              <p className="account__email">{mfaPending.email}</p>
              <p>휴대폰의 인증 앱(Google Authenticator 등)에서 윤주팜 항목의 6자리 숫자를 입력해주세요. 숫자는 30초마다 바뀝니다.</p>
              <label className="field">
                <span>인증 코드</span>
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]*"
                  maxLength={7}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  autoFocus
                  required
                />
              </label>
              {error && <p className="form__error">{error}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '확인 중...' : '확인'}
              </button>
            </form>
            <button
              type="button"
              className="link-btn"
              onClick={async () => {
                await cancelMfa()
                setCode('')
                go('login')
              }}
            >
              ← 다른 계정으로 로그인
            </button>
          </>
        )}

        {view === 'forgot' && (
          <>
            <form className="form" onSubmit={handleForgot}>
              {emailField}
              {error && <p className="form__error">{error}</p>}
              {notice && <p className="form__notice">{notice}</p>}
              <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
                {submitting ? '보내는 중...' : '재설정 링크 보내기'}
              </button>
            </form>
            {!user && (
              <button type="button" className="link-btn" onClick={() => go('login')}>
                ← 로그인으로 돌아가기
              </button>
            )}
          </>
        )}

      </div>
    </div>,
    document.body,
  )
}
