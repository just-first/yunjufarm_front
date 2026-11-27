'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'
import { supabase } from '@/lib/db/supabaseClient.js'

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

// 재설정 메일의 링크를 누르면 Supabase가 이 브라우저에 임시 로그인 세션을 만들어 줍니다.
// 그 세션으로 새 비밀번호를 저장합니다. 세션이 없으면(만료·잘못된 링크) 다시 요청하도록 안내합니다.
export default function ResetPasswordForm() {
  const { openModal } = useAuth()
  // checking | ready | invalid | done
  const [state, setState] = useState('checking')
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && (event === 'PASSWORD_RECOVERY' || session)) setState((s) => (s === 'done' ? s : 'ready'))
    })
    const invalid = () => active && setState((s) => (s === 'checking' ? 'invalid' : s))
    // 만료된 링크는 Supabase가 주소에 error(예: otp_expired)를 붙여 돌려보냅니다. 기다릴 것 없이 바로 안내합니다.
    const params = new URLSearchParams(`${window.location.search.slice(1)}&${window.location.hash.slice(1)}`)
    if (params.get('error') || params.get('error_code')) invalid()
    // 링크의 인증 정보를 세션으로 바꾸는 데 잠깐 걸리므로, 조금 기다린 뒤에도 세션이 없으면 잘못된 링크로 봅니다.
    const timer = setTimeout(async () => {
      try {
        const { data: current } = await supabase.auth.getSession()
        if (!current.session) invalid()
      } catch {
        invalid()
      }
    }, 1500)
    // 세션 확인이 응답 없이 멈춰도 '확인하고 있어요'에 계속 머물지 않게 마지막으로 한 번 더 끊습니다.
    const giveUp = setTimeout(invalid, 6000)
    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(giveUp)
      data.subscription.unsubscribe()
    }
  }, [])

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    if (!PASSWORD_RULE.test(form.password)) return setError('비밀번호는 영문과 숫자를 섞어 8자 이상 입력해주세요.')
    if (form.password !== form.confirm) return setError('비밀번호가 서로 일치하지 않습니다.')
    setError('')
    setSubmitting(true)
    const { error: failed } = await supabase.auth.updateUser({ password: form.password })
    setSubmitting(false)
    if (!failed) return setState('done')
    setError(
      /different from the old/i.test(failed.message) ? '이전과 다른 비밀번호를 입력해주세요.' : '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해주세요.',
    )
  }

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 420 }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: 20, textAlign: 'center' }}>비밀번호 재설정</h1>

        {state === 'checking' && <p className="form__notice">링크를 확인하고 있어요...</p>}

        {state === 'invalid' && (
          <>
            <p className="form__notice">
              링크가 만료됐거나 잘못됐어요. 재설정 메일의 링크는 한 번만, 잠깐 동안만 쓸 수 있어요. 아래에서 메일을 다시 받아 주세요.
            </p>
            <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 16 }} onClick={() => openModal('forgot')}>
              재설정 메일 다시 받기
            </button>
            <Link href="/" className="btn btn--outline btn--block" style={{ marginTop: 8 }}>
              홈으로
            </Link>
          </>
        )}

        {state === 'ready' && (
          <form className="form" onSubmit={submit}>
            <label className="field">
              <span>새 비밀번호</span>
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
              <span>새 비밀번호 확인</span>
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
            {error && <p className="form__error">{error}</p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? '저장 중...' : '비밀번호 바꾸기'}
            </button>
          </form>
        )}

        {state === 'done' && (
          <>
            <p className="form__notice">비밀번호를 바꿨어요. 이제 새 비밀번호로 로그인할 수 있어요.</p>
            <Link href="/" className="btn btn--primary btn--block" style={{ marginTop: 16 }}>
              쇼핑하러 가기
            </Link>
          </>
        )}
      </div>
    </section>
  )
}
