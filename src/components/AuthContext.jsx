import { useState } from 'react'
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
  const [user, setUser] = useState(() => read(SESSION_KEY, null))
  const [modalOpen, setModalOpen] = useState(false)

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
        openModal: () => setModalOpen(true),
        closeModal: () => setModalOpen(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
