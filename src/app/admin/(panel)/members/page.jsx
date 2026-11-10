import { connection } from 'next/server'
import { getMembers } from '@/lib/admin/repo.js'
import MembersManager from './MembersManager.jsx'

export const metadata = { title: '회원 관리' }

export default async function AdminMembersPage({ searchParams }) {
  await connection()
  const [{ status }, { members, dbError, thisMonth }] = await Promise.all([searchParams, getMembers()])

  return (
    <MembersManager
      members={members}
      dbError={dbError}
      initialStatus={typeof status === 'string' ? status : 'all'}
      thisMonth={thisMonth}
    />
  )
}
