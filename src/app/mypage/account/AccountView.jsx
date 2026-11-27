'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth.js'
import MfaSection from './MfaSection.jsx'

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

        <MfaSection />

        <WithdrawSection />

        <p style={{ marginTop: 16 }}>
          <Link href="/mypage">← 마이페이지로</Link>
        </p>
      </div>
    </div>
  )
}

const CONFIRM_TEXT = '탈퇴합니다'

// 회원 탈퇴. 진행 중인 주문이 있거나 판매자·관리자 계정이면 서버가 막고 이유를 알려 줍니다. (/api/account/withdraw)
function WithdrawSection() {
  const { user, withdraw } = useAuth()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (confirm.trim() !== CONFIRM_TEXT) return setError(`확인 칸에 '${CONFIRM_TEXT}'를 그대로 입력해주세요.`)
    if (!window.confirm('정말 탈퇴할까요? 되돌릴 수 없어요.')) return
    setError('')
    setSubmitting(true)
    const result = await withdraw({ confirm: confirm.trim(), password })
    setSubmitting(false)
    if (!result.ok) return setError(result.message)
    window.alert('탈퇴가 끝났어요. 그동안 윤주농장을 이용해 주셔서 감사합니다.')
    router.replace('/')
  }

  return (
    <section className="mk-panel" style={{ marginTop: 16 }}>
      <h2 className="mk-panel__title">회원 탈퇴</h2>
      {!open ? (
        <button type="button" className="mk-link-btn" onClick={() => setOpen(true)}>
          회원 탈퇴하기
        </button>
      ) : (
        <form onSubmit={submit} style={{ maxWidth: 420 }}>
          <ul className="mk-shop__hint" style={{ paddingLeft: 18 }}>
            <li>장바구니·찜·배송지·구매 후기 등 계정 정보가 지워지고 되돌릴 수 없어요.</li>
            <li>주문 내역은 전자상거래법에 따라 5년간 보관한 뒤 지워요.</li>
            <li>진행 중인 주문(배송 전·배송 완료·반품 중)이 있으면 탈퇴할 수 없어요. 받은 주문은 [구매 확정]을 누르면 돼요.</li>
            <li>판매자 계정은 고객센터 1:1 문의로 요청해 주세요.</li>
          </ul>
          {user?.hasPassword && (
            <div className="mk-field">
              <label htmlFor="withdraw-password">현재 비밀번호</label>
              <input
                id="withdraw-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          )}
          <div className="mk-field">
            <label htmlFor="withdraw-confirm">확인을 위해 &lsquo;{CONFIRM_TEXT}&rsquo;를 입력해주세요</label>
            <input id="withdraw-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={CONFIRM_TEXT} required />
          </div>
          {error && (
            <p className="mk-field__error" role="alert">
              {error}
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="submit" className="mk-btn mk-btn--outline" disabled={submitting}>
              {submitting ? '처리 중...' : '탈퇴하기'}
            </button>
            <button type="button" className="mk-link-btn" onClick={() => setOpen(false)}>
              취소
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
