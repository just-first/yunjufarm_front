'use client'

import { useActionState } from 'react'
import { deleteAdminAction } from '../../../actions.js'

export default function DeleteAdminButton({ id, name }) {
  const [state, action, pending] = useActionState(deleteAdminAction, null)

  const confirmDelete = (e) => {
    if (!window.confirm(`${name} 관리자를 삭제할까요? 삭제하면 바로 로그인할 수 없게 됩니다.`)) {
      e.preventDefault()
    }
  }

  return (
    <form action={action} onSubmit={confirmDelete}>
      <input type="hidden" name="id" value={id} />
      <button className="admin-danger-btn" disabled={pending}>
        {pending ? '삭제 중…' : '삭제'}
      </button>
      {state?.error && <p className="form__error">{state.error}</p>}
    </form>
  )
}
