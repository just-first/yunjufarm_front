'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/
const EMPTY = { current: '', next: '', confirm: '' }

const FIELDS = [
  { key: 'current', label: '현재 비밀번호', autoComplete: 'current-password' },
  { key: 'next', label: '새 비밀번호', autoComplete: 'new-password', placeholder: '영문·숫자 포함 8자 이상' },
  { key: 'confirm', label: '새 비밀번호 확인', autoComplete: 'new-password' },
]

// 마이페이지 → 계정 관리. 로그인 확인은 page.jsx(서버)가 먼저 합니다.
export default function AccountView() {
  const { user, changePassword, openModal } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value })
    setDone(false)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!PASSWORD_RULE.test(form.next)) return setError('새 비밀번호는 영문과 숫자를 섞어 8자 이상 입력해주세요.')
    if (form.next !== form.confirm) return setError('새 비밀번호가 서로 일치하지 않습니다.')
    setError('')
    setSubmitting(true)
    const result = await changePassword({ current: form.current, next: form.next })
    setSubmitting(false)
    if (!result.ok) return setError(result.message)
    setForm(EMPTY)
    if (result.relogin) return openModal('login')
    setDone(true)
  }

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop mk-my">
        <h1 className="mk-shop__title">계정 관리</h1>

        <section className="mk-panel">
          <h2 className="mk-panel__title">내 정보</h2>
          <p>
            <strong>{user?.name || '회원'}</strong> · {user?.email}
          </p>
        </section>

        <section className="mk-panel" style={{ marginTop: 16 }}>
          <h2 className="mk-panel__title">비밀번호 변경</h2>
          {user && !user.hasPassword ? (
            <p>Google 계정으로 가입해서 비밀번호가 없어요. Google 로그인으로 들어오시면 됩니다.</p>
          ) : (
            <form onSubmit={submit} style={{ maxWidth: 420 }}>
              {FIELDS.map((f) => (
                <div key={f.key} className="mk-field">
                  <label htmlFor={`pw-${f.key}`}>{f.label}</label>
                  <input
                    id={`pw-${f.key}`}
                    type="password"
                    value={form[f.key]}
                    onChange={set(f.key)}
                    autoComplete={f.autoComplete}
                    placeholder={f.placeholder}
                    required
                  />
                </div>
              ))}
              {error && <p className="mk-field__error">{error}</p>}
              {done && <p>비밀번호를 바꿨어요. 다른 기기에서는 로그아웃됐으니 새 비밀번호로 다시 로그인해주세요.</p>}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
                <button type="submit" className="mk-btn mk-btn--green" disabled={submitting}>
                  {submitting ? '바꾸는 중...' : '비밀번호 바꾸기'}
                </button>
                <button type="button" className="mk-link-btn" onClick={() => openModal('forgot')}>
                  현재 비밀번호를 모르겠어요
                </button>
              </div>
            </form>
          )}
        </section>

        <p style={{ marginTop: 16 }}>
          <Link href="/mypage">← 마이페이지로</Link>
        </p>
      </div>
    </div>
  )
}
