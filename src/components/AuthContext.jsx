'use client'

import { useEffect, useState } from 'react'
import { AuthContext } from './auth.js'
import { supabase } from '@/lib/db/supabaseClient.js'
import { isEmailLike, LOGIN_FAILED_MESSAGE } from '@/lib/auth/username.js'

// Supabase user -> 화면에서 쓰는 최소 사용자 정보(name, email)로 변환합니다.
// name은 이메일 가입 시 options.data.name(user_metadata.name)에서,
// Google 가입은 user_metadata.full_name으로 들어오므로 둘 다 확인합니다.
const toProfile = (user) => {
  if (!user) return null
  return {
    id: user.id,
    name: user.user_metadata?.name ?? user.user_metadata?.full_name ?? '',
    email: user.email ?? '',
  }
}

// Supabase가 영어로 주는 에러 메시지를 기존 화면 문구에 맞게 바꿔줍니다.
const AUTH_ERROR_MESSAGES = {
  'Invalid login credentials': LOGIN_FAILED_MESSAGE,
  'User already registered': '이미 가입된 이메일입니다.',
}

// 0021 적용 후 중복 아이디로 가입하면 handle_new_user()의 unique 제약 위반으로 auth.users 생성
// 자체가 롤백되고, GoTrue는 이를 일반적인 "Database error saving new user" 문구로 돌려줍니다
// (정확한 문구는 0021을 실제로 적용한 뒤 확인이 필요합니다 — supabase/migrations/0021_username_login.sql 하단 참고).
const translateError = (message) => {
  if (AUTH_ERROR_MESSAGES[message]) return AUTH_ERROR_MESSAGES[message]
  if (/database error saving new user/i.test(message)) {
    return '이미 사용 중인 아이디이거나 가입 처리 중 문제가 발생했어요. 아이디를 바꿔 다시 시도해주세요.'
  }
  return message
}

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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  // 로그인 창을 어느 화면(login | signup)으로 열지 정합니다.
  const [modalView, setModalView] = useState('login')
  // Google 로그인에서 돌아왔지만 실패/취소한 경우의 안내 메시지입니다.
  const [oauthError, setOauthError] = useState(null)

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

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      // oxlint-disable-next-line react/set-state-in-effect
      setUser(toProfile(session?.user))
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(toProfile(session?.user))
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signup = async ({ name, email, username, password }) => {
    const trimmedUsername = username?.trim().toLowerCase()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // username은 선택 항목입니다. 비어 있으면 metadata에 아예 넣지 않아 handle_new_user()가
      // null로 저장하게 둡니다(0021 미적용 DB에서는 이 키가 있어도 트리거가 무시합니다).
      options: { data: { name, username: trimmedUsername || undefined } },
    })
    if (error) return { ok: false, message: translateError(error.message) }

    // 이메일 인증이 켜져 있으면 signUp 직후에는 세션이 생기지 않습니다.
    if (!data.session) {
      return {
        ok: true,
        needsEmailConfirmation: true,
        message: '가입을 완료하려면 이메일로 받은 인증 링크를 눌러주세요.',
      }
    }
    return { ok: true }
  }

  // 로그인 입력칸은 이메일/아이디를 함께 받습니다(필드 이름은 기존 그대로 email을 씁니다).
  // '@'가 있으면 이메일로 보고 기존 방식 그대로 Supabase Auth를 바로 부릅니다 — 이 경로는
  // 전혀 바뀌지 않았습니다. 아이디면 "아이디 → 이메일" 변환이 필요해 서버 Route Handler를
  // 거칩니다(변환된 이메일은 브라우저로 내려오지 않고, 서버가 로그인까지 처리한 세션만 받습니다).
  const login = async ({ email, password }) => {
    const identifier = email.trim()
    if (isEmailLike(identifier)) {
      const { error } = await supabase.auth.signInWithPassword({ email: identifier, password })
      if (error) return { ok: false, message: translateError(error.message) }
      return { ok: true }
    }

    try {
      const res = await fetch('/api/auth/username/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: identifier, password }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok || !result.session) return { ok: false, message: result.error ?? LOGIN_FAILED_MESSAGE }

      const { error } = await supabase.auth.setSession(result.session)
      if (error) return { ok: false, message: LOGIN_FAILED_MESSAGE }
      return { ok: true }
    } catch {
      return { ok: false, message: LOGIN_FAILED_MESSAGE }
    }
  }

  const logout = async () => {
    await supabase.auth.signOut()
  }

  // Google 로그인/가입 버튼 공용 핸들러입니다. 성공하면 Google 동의 화면으로
  // 페이지가 이동하고, redirectTo(현재 origin)로 돌아온 뒤 위 useEffect가 세션을 반영합니다.
  // 같은 이메일의 기존 계정과 합치거나 새로 만드는 처리는 하지 않고, Supabase의 판단을
  // 그대로 따릅니다(충돌 시 Supabase가 돌려주는 에러를 그대로 보여줍니다).
  const loginWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) return { ok: false, message: translateError(error.message) }
    return { ok: true }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        signup,
        login,
        logout,
        loginWithGoogle,
        oauthError,
        clearOauthError: () => setOauthError(null),
        modalOpen,
        modalView,
        openModal: (view = 'login') => {
          setModalView(view)
          setModalOpen(true)
        },
        closeModal: () => setModalOpen(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
