import { redirect } from 'next/navigation'
import { getAdmin } from '@/lib/admin/dal.js'
import { LeafMark } from '@/components/Icons.jsx'
import LoginForm from './LoginForm.jsx'

export const metadata = { title: '로그인' }

export default async function AdminLoginPage({ searchParams }) {
  if (await getAdmin()) redirect('/admin')
  const { next } = await searchParams

  return (
    <div className="admin-login">
      <div className="admin-login__card">
        <p className="admin-login__brand">
          <LeafMark className="logo__mark" />
          윤주 관리자
        </p>
        <h1 className="admin-login__title">관리자 로그인</h1>
        <LoginForm next={typeof next === 'string' ? next : ''} />
      </div>
    </div>
  )
}
