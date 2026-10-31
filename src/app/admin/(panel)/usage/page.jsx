import { getAiUsage } from '@/lib/admin/repo.js'
import UsageView from './UsageView.jsx'
import './usage.css'

export const metadata = { title: '사용량' }

export default async function AdminUsagePage() {
  const usage = await getAiUsage()

  return <UsageView usage={usage} />
}
