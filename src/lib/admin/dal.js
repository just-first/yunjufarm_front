import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { findAdminById } from './accounts.js'
import { SESSION_COOKIE, decodeSession } from './session.js'

// 쿠키 서명만 보지 않고 계정 저장소까지 확인합니다.
// 그래서 삭제된 관리자나 비밀번호가 바뀐 뒤의 옛 세션은 바로 막힙니다.
export const getAdmin = cache(async () => {
  const cookieStore = await cookies()
  const session = decodeSession(cookieStore.get(SESSION_COOKIE)?.value)
  if (!session) return null
  const admin = await findAdminById(session.adminId)
  if (!admin || admin.sessionVersion !== session.v) return null
  return admin
})

// 관리자 화면과 관리자 기능(Server Action)은 처음에 반드시 이 함수를 호출합니다.
export async function requireAdmin() {
  const admin = await getAdmin()
  if (!admin) redirect('/admin/login')
  return admin
}
