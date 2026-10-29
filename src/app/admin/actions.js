'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { authenticate, changePassword, createAdmin, deleteAdmin } from '@/lib/admin/accounts.js'
import { requireAdmin } from '@/lib/admin/dal.js'
import { createSession, deleteSession } from '@/lib/admin/session.js'

// 같은 아이디로 비밀번호를 연달아 틀리면 잠시 로그인을 막습니다.
// 서버 메모리에만 기록하므로 서버를 재시작하면 초기화됩니다.
const MAX_FAILURES = 5
const LOCK_MS = 5 * 60 * 1000
const failures = new Map()

// 로그인 후 이동할 주소는 관리자 화면 안쪽으로만 허용합니다. (외부 사이트로 보내는 링크 악용 방지)
const safeNext = (value) => {
  const next = String(value ?? '')
  return next.startsWith('/admin') && !next.startsWith('/admin/login') ? next : '/admin'
}

export async function loginAction(_prev, formData) {
  const loginId = String(formData.get('loginId') ?? '').trim().toLowerCase()
  const record = failures.get(loginId)
  if (record && record.count >= MAX_FAILURES && Date.now() - record.at < LOCK_MS) {
    return { error: '로그인 시도가 너무 많습니다. 5분 뒤 다시 시도해주세요.', loginId }
  }

  const admin = await authenticate(loginId, formData.get('password'))
  if (!admin) {
    const count = record && Date.now() - record.at < LOCK_MS ? record.count + 1 : 1
    failures.set(loginId, { count, at: Date.now() })
    return { error: '아이디 또는 비밀번호가 일치하지 않습니다.', loginId }
  }

  failures.delete(loginId)
  await createSession(admin)
  redirect(safeNext(formData.get('next')))
}

export async function logoutAction() {
  await deleteSession()
  redirect('/admin/login')
}

export async function createAdminAction(_prev, formData) {
  const me = await requireAdmin()
  const result = await createAdmin({
    loginId: formData.get('loginId'),
    name: formData.get('name'),
    password: formData.get('password'),
    createdBy: me.id,
  })
  if (!result.ok) return { error: result.message }
  revalidatePath('/admin/settings/accounts')
  return { notice: `${result.admin.name}(${result.admin.loginId}) 관리자를 추가했습니다.` }
}

export async function deleteAdminAction(_prev, formData) {
  const me = await requireAdmin()
  const result = await deleteAdmin(String(formData.get('id')), me.id)
  if (!result.ok) return { error: result.message }
  revalidatePath('/admin/settings/accounts')
  return { notice: '삭제했습니다.' }
}

export async function changePasswordAction(_prev, formData) {
  const me = await requireAdmin()
  if (formData.get('next') !== formData.get('confirm')) {
    return { error: '새 비밀번호가 서로 일치하지 않습니다.' }
  }
  const result = await changePassword(me.id, formData.get('current'), formData.get('next'))
  if (!result.ok) return { error: result.message }
  // 비밀번호를 바꾸면 기존 세션이 모두 무효가 되므로, 지금 브라우저에는 새 세션을 발급합니다.
  await createSession(result.admin)
  return { notice: '비밀번호를 변경했습니다. 다른 기기에서는 다시 로그인해야 합니다.' }
}
