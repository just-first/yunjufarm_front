'use client'

import { useEffect, useState } from 'react'
import { AuthContext } from './auth.js'
import { setKeepLogin, supabase } from '@/lib/db/supabaseClient.js'
import { isSafeNext } from '@/lib/auth/safeNext.js'
import { needsMfa, verifiedTotp } from '@/lib/auth/mfa.js'

// 회원은 이메일 + 비밀번호(또는 Google·네이버)로만 로그인합니다. 아이디 로그인은 관리자만 씁니다
// (홈페이지 로그인 창에 아이디를 넣거나 /admin/login).
const LOGIN_FAILED_MESSAGE = '이메일 또는 비밀번호가 일치하지 않습니다.'

// Supabase user -> 화면에서 쓰는 최소 사용자 정보(name, email)로 변환합니다.
// name은 이메일 가입 시 options.data.name(user_metadata.name)에서,
// Google 가입은 user_metadata.full_name으로 들어오므로 둘 다 확인합니다.
const toProfile = (user) => {
  if (!user) return null
  return {
    id: user.id,
    name: user.user_metadata?.name || user.user_metadata?.full_name || '',
    email: user.email ?? '',
    // 가입 동의 기록이 없는 계정(Google로 처음 들어온 계정 등)은 동의 화면을 먼저 거칩니다.
    needsConsent: !Array.isArray(user.user_metadata?.consents),
    // 이메일·비밀번호로 가입한 계정만 비밀번호가 있습니다(Google로만 가입한 계정은 없음).
    hasPassword: (user.app_metadata?.providers ?? [user.app_metadata?.provider]).includes('email'),
  }
}

// Supabase가 영어로 주는 에러 메시지를 기존 화면 문구에 맞게 바꿔줍니다.
const AUTH_ERROR_MESSAGES = {
  'Invalid login credentials': LOGIN_FAILED_MESSAGE,
  'User already registered': '이미 가입된 이메일입니다.',
  'Email not confirmed': '이메일 인증을 아직 마치지 않았어요. 가입할 때 받은 메일의 인증 링크를 눌러주세요.',
}

const translateError = (message) => {
  if (AUTH_ERROR_MESSAGES[message]) return AUTH_ERROR_MESSAGES[message]
  if (/rate limit|too many/i.test(message)) return '요청이 너무 잦아요. 잠시 후 다시 시도해주세요.'
  if (/database error saving new user/i.test(message)) return '가입 처리 중 문제가 발생했어요. 잠시 후 다시 시도해주세요.'
  return message
}

// 인증·재설정 메일의 링크가 돌아올 주소입니다.
const backTo = (path = '/') => `${window.location.origin}${path}`

// Google 로그인 화면에서 취소하거나 실패하면 Supabase가 redirectTo 주소에
// ?error=... / #error=... 형태로 돌려보냅니다. 이를 사람이 읽을 메시지로 바꿉니다.
const translateOAuthError = (code, description) => {
  if (code === 'access_denied') return 'Google 로그인을 취소했습니다.'
  return description || 'Google 로그인에 실패했습니다. 잠시 후 다시 시도해주세요.'
}

// redirectTo로 돌아온 주소에서 Supabase가 남긴 에러 정보를 읽고, 다시 새로고침해도
// 같은 에러가 반복되지 않도록 주소창에서 지웁니다.
const consumeOAuthErrorFromLocation = () => {
  const url = new URL(window.location.href)
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))
  const code = url.searchParams.get('error') ?? hashParams.get('error')
  if (!code) return null

  const description = url.searchParams.get('error_description') ?? hashParams.get('error_description')

  url.searchParams.delete('error')
  url.searchParams.delete('error_code')
  url.searchParams.delete('error_description')
  url.hash = ''
  const query = url.searchParams.toString()
  window.history.replaceState({}, '', `${url.pathname}${query ? `?${query}` : ''}`)

  return translateOAuthError(code, description)
}

// 로그인이 필요한 화면(/mypage 등)은 서버가 '/?login=1&next=/mypage'로 보냅니다. 로그인 창을 열고,
// 로그인하면 next로 돌아갑니다. 다른 사이트로 튕기지 않도록 이 사이트 안의 경로('/…')만 받습니다.
const consumeLoginRequestFromLocation = () => {
  const url = new URL(window.location.href)
  if (url.searchParams.get('login') !== '1') return null
  const next = url.searchParams.get('next') ?? ''
  url.searchParams.delete('login')
  url.searchParams.delete('next')
  const query = url.searchParams.toString()
  window.history.replaceState({}, '', `${url.pathname}${query ? `?${query}` : ''}${url.hash}`)
  return { next: isSafeNext(next) ? next : null }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // 저장된 세션을 처음 확인했는지. 확인 전에는 user가 null이어도 '비로그인'으로 단정하지 않습니다. (장바구니·찜)
  const [authReady, setAuthReady] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  // 로그인 창을 어느 화면(login | signup | agree)으로 열지 정합니다.
  const [modalView, setModalView] = useState('login')
  // Google 로그인에서 돌아왔지만 실패/취소한 경우의 안내 메시지입니다.
  const [oauthError, setOauthError] = useState(null)
  // 로그인한 뒤 돌아갈 경로(로그인이 필요한 화면에서 넘어온 경우)
  const [nextPath, setNextPath] = useState(null)
  // 2단계 인증을 켠 계정이 비밀번호(또는 구글·네이버)까지만 확인한 상태 { factorId, email }.
  // 이때는 로그인하지 않은 것으로 보고(user = null), 로그인 창의 'mfa' 화면에서 6자리 코드를 받습니다. (src/lib/auth/mfa.js)
  const [mfaPending, setMfaPending] = useState(null)

  // 세션 하나를 화면 상태로 옮깁니다. 코드 확인 전(aal1) 세션이면 로그인으로 치지 않고 코드 입력 창을 띄웁니다.
  // onAuthStateChange 안에서도 부르므로 Supabase를 다시 부르지 않고 토큰만 읽습니다(supabase-js 잠금 교착 방지).
  const applySession = (session) => {
    if (needsMfa(session)) {
      setUser(null)
      setMfaPending({ factorId: verifiedTotp(session.user).id, email: session.user.email ?? '' })
      setModalView('mfa')
      setModalOpen(true)
      return
    }
    setMfaPending(null)
    setUser(toProfile(session?.user))
  }

  // 새로고침 후에도 로그인 상태가 유지되도록 현재 세션을 복원하고,
  // 이후 로그인/로그아웃/토큰 갱신 이벤트를 구독해 user 상태를 Supabase와 동기화합니다.
  // supabase-js는 Google OAuth에서 돌아온 주소(?code=... 또는 #access_token=...)도
  // 클라이언트 생성 시점에 자동으로 감지해 세션으로 교환하므로 별도 콜백 라우트가 없어도 됩니다.
  useEffect(() => {
    let active = true

    const message = consumeOAuthErrorFromLocation()
    if (message) {
      // oxlint-disable-next-line react/set-state-in-effect
      setOauthError(message)
      // oxlint-disable-next-line react/set-state-in-effect
      setModalView('login')
      // oxlint-disable-next-line react/set-state-in-effect
      setModalOpen(true)
    }

    const loginRequest = consumeLoginRequestFromLocation()
    if (loginRequest) {
      // oxlint-disable-next-line react/set-state-in-effect
      setNextPath(loginRequest.next)
      // oxlint-disable-next-line react/set-state-in-effect
      setModalView('login')
      // oxlint-disable-next-line react/set-state-in-effect
      setModalOpen(true)
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      applySession(session)
      setAuthReady(true)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  // 헤더 드롭다운에 판매자·관리자 페이지 링크를 보여 주려고 본인 역할(buyer·seller·admin)을 읽습니다.
  // user_roles는 RLS로 본인 것만 보이므로 브라우저에서 바로 읽어도 됩니다. 링크만 정하는 값이고,
  // 실제 권한은 /seller·/admin 서버 쪽에서 다시 확인합니다.
  const [roleState, setRoleState] = useState({ userId: null, roles: [] })
  const roles = user && roleState.userId === user.id ? roleState.roles : []
  useEffect(() => {
    if (!user?.id) return
    let active = true
    supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (active) setRoleState({ userId: user.id, roles: (data ?? []).map((r) => r.role) })
      })
    return () => {
      active = false
    }
  }, [user?.id])

  // Google로 처음 들어온 계정처럼 동의 기록이 없으면 동의 화면을 띄웁니다(LoginModal의 'agree' 화면).
  useEffect(() => {
    if (!user?.needsConsent) return
    // oxlint-disable-next-line react/set-state-in-effect
    setModalView('agree')
    // oxlint-disable-next-line react/set-state-in-effect
    setModalOpen(true)
  }, [user?.needsConsent])

  // 가입 동의가 있는 계정으로 로그인되면 서버가 consents 테이블에 옮겨 적습니다(이미 있으면 그대로). 계정마다 한 번만 부릅니다.
  const [syncedConsentFor, setSyncedConsentFor] = useState(null)
  useEffect(() => {
    if (!user?.id || user.needsConsent || syncedConsentFor === user.id) return
    // oxlint-disable-next-line react/set-state-in-effect
    setSyncedConsentFor(user.id)
    fetch('/api/account/consents', { method: 'POST' }).catch(() => {})
  }, [user?.id, user?.needsConsent, syncedConsentFor])

  // 약관 동의([{ kind, agreed, version }])는 가입 정보(user_metadata.consents)에 함께 실어 보냅니다.
  // 로그인되면 위 효과가 /api/account/consents로 consents 테이블에 기록합니다.
  const signup = async ({ name, email, password, consents }) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim(), consents }, emailRedirectTo: backTo() },
    })
    if (error) return { ok: false, message: translateError(error.message) }
    // 이메일 인증이 켜져 있으면 가입 직후에는 세션이 없고, 인증 링크를 눌러야 로그인됩니다.
    return { ok: true, needsEmailConfirmation: !data.session }
  }

  // '@'가 없는 값은 관리자 아이디로 봅니다. 서버가 관리자 세션(HttpOnly 쿠키)과 쇼핑몰 세션을 함께 만들어 줍니다.
  // 실패 이유(관리자 아이디가 아님·비밀번호 틀림)는 구분하지 않고 notEmail로만 알려서, 화면은 평범한
  // "이메일에 '@'를 넣어 주세요" 안내를 띄웁니다. 관리자 아이디가 있는지 밖에서 알 수 없게 하기 위함입니다.
  const loginAsAdmin = async (loginId, password) => {
    const res = await fetch('/api/auth/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login_id: loginId, password, shop: true }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    if (!res || res.status >= 500) return { ok: false, message: '로그인 처리 중 문제가 발생했어요. 잠시 후 다시 시도해주세요.' }
    if (res.status === 429) return { ok: false, message: data.error }
    // 2단계 인증을 켠 관리자 계정은 관리자 로그인 화면에서 코드까지 넣어야 합니다(서버가 안내 문구를 줌).
    if (data.mfaRequired) return { ok: false, message: data.error }
    if (!res.ok || !data.session) return { ok: false, notEmail: true }
    const { error } = await supabase.auth.setSession(data.session)
    return error ? { ok: false, message: '로그인 처리 중 문제가 발생했어요. 잠시 후 다시 시도해주세요.' } : { ok: true }
  }

  // keep: 로그인 창의 "로그인 상태 유지". 세션 쿠키가 만들어지기 전에 표시 쿠키부터 정합니다. (src/lib/auth/keepLogin.js)
  const login = async ({ email, password, keep }) => {
    setKeepLogin(keep)
    if (!email.includes('@')) return loginAsAdmin(email.trim(), password)
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    // 2단계 인증을 켠 계정: 비밀번호는 맞았고, 이어서 로그인 창이 'mfa' 화면으로 바뀝니다(applySession).
    if (!error) return needsMfa(data.session) ? { ok: false, mfa: true } : { ok: true }
    return { ok: false, notConfirmed: error.message === 'Email not confirmed', message: translateError(error.message) }
  }

  const resendConfirmation = async (email) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: backTo() } })
    return error ? { ok: false, message: translateError(error.message) } : { ok: true }
  }

  // 가입하지 않은 이메일이어도 똑같이 "보냈다"고 답합니다(가입 여부를 밖에서 알 수 없게).
  const requestPasswordReset = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: backTo('/auth/reset-password') })
    return error ? { ok: false, message: translateError(error.message) } : { ok: true }
  }

  // 동의 기록이 없는 계정이 동의 화면에서 동의했을 때 남깁니다.
  const saveConsents = async (consents) => {
    // needsConsent가 false로 바뀌면 위 효과가 consents 테이블에 기록합니다.
    const { error } = await supabase.auth.updateUser({ data: { consents } })
    return error ? { ok: false, message: translateError(error.message) } : { ok: true }
  }

  // 마이페이지 → 계정 관리. 현재 비밀번호를 서버에서 확인한 뒤 바꿉니다(/api/auth/password).
  const changePassword = async ({ current, next }) => {
    const res = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current, next }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    if (!res?.ok) return { ok: false, message: data?.error ?? '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해주세요.' }
    // 비밀번호가 바뀌면 Supabase가 이 계정의 모든 세션(다른 기기·관리자 세션 포함)을 끊습니다.
    // 지금 쓰던 브라우저는 새 비밀번호로 바로 다시 로그인해 둡니다.
    const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: next })
    return { ok: true, relogin: Boolean(error) }
  }

  // 마이페이지 → 계정 관리 → 회원 탈퇴. 서버가 처리하고 나면 이 브라우저의 세션만 지웁니다(계정이 이미 없을 수 있어서 local).
  const withdraw = async ({ confirm, password }) => {
    const res = await fetch('/api/account/withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm, password }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    if (!res?.ok) return { ok: false, message: data?.error ?? '탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해주세요.' }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    return { ok: true }
  }

  // 로그인 창 'mfa' 화면: 인증 앱의 6자리 코드를 확인하면 같은 세션이 aal2로 올라갑니다.
  // 성공하면 onAuthStateChange(MFA_CHALLENGE_VERIFIED)도 오지만, 화면이 바로 바뀌도록 여기서도 반영합니다.
  const verifyMfa = async (code) => {
    if (!mfaPending) return { ok: false, message: '로그인을 처음부터 다시 해주세요.' }
    const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaPending.factorId, code: code.trim() })
    if (error) {
      if (/rate limit|too many/i.test(error.message)) return { ok: false, message: '요청이 너무 잦아요. 잠시 후 다시 시도해주세요.' }
      return { ok: false, message: '인증 코드가 맞지 않아요. 앱에 표시된 새 코드로 다시 시도해주세요.' }
    }
    const { data: current } = await supabase.auth.getSession()
    applySession(current.session ?? data)
    return { ok: true }
  }

  // 코드 입력을 그만두면 비밀번호까지만 확인한 세션을 이 브라우저에서 지웁니다.
  const cancelMfa = async () => {
    setMfaPending(null)
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  }

  // 관리자는 관리자 세션(HttpOnly 쿠키)도 함께 끊습니다. 쿠키는 JS가 못 읽으니 서버에 지워 달라고 합니다.
  const logout = async () => {
    if (roles.includes('admin')) await fetch('/api/auth/admin/logout', { method: 'POST' }).catch(() => {})
    await supabase.auth.signOut()
  }

  // Google 로그인/가입 버튼 공용 핸들러입니다. 성공하면 Google 동의 화면으로
  // 페이지가 이동하고, redirectTo(현재 origin)로 돌아온 뒤 위 useEffect가 세션을 반영합니다.
  // 같은 이메일의 기존 계정과 합치거나 새로 만드는 처리는 하지 않고, Supabase의 판단을
  // 그대로 따릅니다(충돌 시 Supabase가 돌려주는 에러를 그대로 보여줍니다).
  const loginWithGoogle = async ({ keep } = {}) => {
    setKeepLogin(keep)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}${nextPath ?? ''}` },
    })
    if (error) return { ok: false, message: translateError(error.message) }
    return { ok: true }
  }

  // 네이버 로그인: 서버가 네이버와 주고받고 세션 쿠키까지 만들어 줍니다. (src/lib/auth/naver.js)
  // 실패하면 홈으로 돌아와 ?error=naver&error_description=… 를 위 consumeOAuthErrorFromLocation이 보여 줍니다.
  const loginWithNaver = ({ keep } = {}) => {
    setKeepLogin(keep)
    window.location.assign(`/api/auth/naver/start?next=${encodeURIComponent(nextPath ?? window.location.pathname)}`)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        roles,
        signup,
        login,
        resendConfirmation,
        requestPasswordReset,
        saveConsents,
        changePassword,
        withdraw,
        mfaPending,
        verifyMfa,
        cancelMfa,
        nextPath,
        clearNextPath: () => setNextPath(null),
        logout,
        loginWithGoogle,
        loginWithNaver,
        oauthError,
        clearOauthError: () => setOauthError(null),
        modalOpen,
        modalView,
        openModal: (view = 'login') => {
          setModalView(view)
          setModalOpen(true)
        },
        closeModal: () => {
          setModalOpen(false)
          setNextPath(null)
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
