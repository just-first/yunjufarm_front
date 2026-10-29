import Link from 'next/link'
import { listAdmins } from '@/lib/admin/accounts.js'
import { requireAdmin } from '@/lib/admin/dal.js'
import ChangePasswordForm from './ChangePasswordForm.jsx'
import CreateAdminForm from './CreateAdminForm.jsx'
import DeleteAdminButton from './DeleteAdminButton.jsx'

export const metadata = { title: '관리자 계정' }

const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR')

export default async function AdminAccountsPage() {
  const me = await requireAdmin()
  const admins = await listAdmins()
  const nameOf = (id) => admins.find((a) => a.id === id)?.name ?? '-'

  return (
    <>
      <header className="admin-head">
        <Link href="/admin/settings" className="admin-head__back">
          ← 설정
        </Link>
        <h1>관리자 계정</h1>
        <p>관리자 화면에 로그인할 수 있는 계정입니다. 모든 관리자는 같은 권한을 가집니다.</p>
      </header>

      <section className="admin-panel">
        <h2>관리자 목록 ({admins.length}명)</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>이름</th>
                <th>아이디</th>
                <th>등록일</th>
                <th>등록한 사람</th>
                <th aria-label="관리" />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.name}
                    {a.id === me.id && <span className="admin-badge">나</span>}
                  </td>
                  <td>{a.loginId}</td>
                  <td>{formatDate(a.createdAt)}</td>
                  <td>{a.createdBy ? nameOf(a.createdBy) : '초기 설정'}</td>
                  <td className="admin-table__actions">
                    {a.id !== me.id && admins.length > 1 && <DeleteAdminButton id={a.id} name={a.name} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="admin-grid">
        <section className="admin-panel">
          <h2>관리자 추가</h2>
          <CreateAdminForm />
        </section>
        <section className="admin-panel">
          <h2>내 비밀번호 변경</h2>
          <ChangePasswordForm />
        </section>
      </div>
    </>
  )
}
