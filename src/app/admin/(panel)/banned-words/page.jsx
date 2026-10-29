import { requireAdmin } from '@/lib/admin/dal.js'
import { getBannedWords, TODAY } from '@/lib/admin/repo.js'
import BannedWordsManager from './BannedWordsManager.jsx'

export const metadata = { title: '금지어 사전' }

export default async function AdminBannedWordsPage() {
  await requireAdmin()
  const words = await getBannedWords()

  return <BannedWordsManager initialWords={words} today={TODAY} />
}
