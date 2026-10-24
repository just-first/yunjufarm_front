'use client'

import { useActionState } from 'react'
import { changePasswordAction } from '../../../actions.js'

export default function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null)

  return (
    <form key={state?.notice} className="form" action={action}>
      <label className="field">
        <span>현재 비밀번호</span>
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label className="field">
        <span>새 비밀번호 (8자 이상)</span>
        <input name="next" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="field">
        <span>새 비밀번호 확인</span>
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {state?.error && (
        <p className="form__error" role="alert">
          {state.error}
        </p>
      )}
      {state?.notice && <p className="admin-notice">{state.notice}</p>}
      <button className="btn btn--outline" disabled={pending}>
        {pending ? '변경 중…' : '비밀번호 변경'}
      </button>
    </form>
  )
}
