'use client'

import { useActionState } from 'react'
import { loginAction } from '../actions.js'

export default function LoginForm({ next }) {
  const [state, action, pending] = useActionState(loginAction, null)

  return (
    <form className="form" action={action}>
      <input type="hidden" name="next" value={next} />
      <label className="field">
        <span>아이디</span>
        <input name="loginId" autoComplete="username" autoCapitalize="none" defaultValue={state?.loginId} required />
      </label>
      <label className="field">
        <span>비밀번호</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state?.error && (
        <p className="form__error" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--block btn--lg" disabled={pending}>
        {pending ? '확인 중…' : '로그인'}
      </button>
    </form>
  )
}
