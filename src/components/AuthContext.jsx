'use client'

import { useEffect, useState } from 'react'
import { AuthContext } from './auth.js'

// 백엔드 연동 전까지 브라우저 localStorage로 회원 정보를 흉내 냅니다.
const USERS_KEY = 'yunju-users'
const SESSION_KEY = 'yunju-session'

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 세션 유지 없이 동작합니다.
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  // 로그인 창을 어느 화면(login | signup)으로 열지 정합니다.
  const [modalView, setModalView] = useState('login')

  // 서버에서 미리 만든 화면과 어긋나지 않도록, 저장된 세션은 화면이 뜬 뒤에 불러옵니다.
  // localStorage는 서버에 없으므로 첫 렌더에서는 읽을 수 없습니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setUser(read(SESSION_KEY, null))
  }, [])

  const signup = ({ name, email, password }) => {
    const users = read(USERS_KEY, [])
    if (users.some((u) => u.email === email)) {
      return { ok: false, message: '이미 가입된 이메일입니다.' }
    }
    write(USERS_KEY, [...users, { name, email, password }])
    const session = { name, email }
    write(SESSION_KEY, session)
    setUser(session)
    return { ok: true }
  }

  const login = ({ email, password }) => {
    const found = read(USERS_KEY, []).find((u) => u.email === email && u.password === password)
    if (!found) return { ok: false, message: '이메일 또는 비밀번호가 일치하지 않습니다.' }
    const session = { name: found.name, email: found.email }
    write(SESSION_KEY, session)
    setUser(session)
    return { ok: true }
  }

  const logout = () => {
    write(SESSION_KEY, null)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        signup,
        login,
        logout,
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
