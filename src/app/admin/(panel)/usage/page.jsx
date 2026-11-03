import { connection } from 'next/server'
import { getAiUsage } from '@/lib/admin/repo.js'
import UsageView from './UsageView.jsx'
import './usage.css'

export const metadata = { title: '사용량' }

export default async function AdminUsagePage() {
  // 비용·호출 수가 계속 바뀌므로 열 때마다 읽습니다.
  await connection()
  const { usage, dbError } = await getAiUsage()

  return <UsageView usage={usage} dbError={dbError} />
}
