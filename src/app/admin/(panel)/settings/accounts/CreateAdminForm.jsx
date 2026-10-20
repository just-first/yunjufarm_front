'use client'

import { useActionState } from 'react'
import { createAdminAction } from '../../../actions.js'

export default function CreateAdminForm() {
  const [state, action, pending] = useActionState(createAdminAction, null)

  return (
    // 추가에 성공하면 key가 바뀌어 입력칸이 비워집니다.
    <form key={state?.notice} className="form" action={action}>
      <label className="field">
        <span>이름</span>
        <input name="name" required />
      </label>
      <label className="field">
        <span>아이디 (영문 소문자·숫자, 이메일도 가능)</span>
        <input name="loginId" autoComplete="off" autoCapitalize="none" required />
      </label>
      <label className="field">
        <span>초기 비밀번호 (8자 이상)</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {state?.error && (
        <p className="form__error" role="alert">
          {state.error}
        </p>
      )}
      {state?.notice && <p className="admin-notice">{state.notice}</p>}
      <button className="btn btn--primary" disabled={pending}>
        {pending ? '추가 중…' : '관리자 추가'}
      </button>
    </form>
  )
}
