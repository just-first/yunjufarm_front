import { getMembers, TODAY } from '@/lib/admin/repo.js'
import MembersManager from './MembersManager.jsx'

export const metadata = { title: '회원 관리' }

export default async function AdminMembersPage({ searchParams }) {
  const [{ status }, members] = await Promise.all([searchParams, getMembers()])

  return (
    <MembersManager
      members={members}
      initialStatus={typeof status === 'string' ? status : 'all'}
      thisMonth={TODAY.slice(0, 7)}
    />
  )
}
