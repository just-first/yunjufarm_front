import { connection } from 'next/server'
import { getBannedWords } from '@/lib/admin/repo.js'
import BannedWordsManager from './BannedWordsManager.jsx'

export const metadata = { title: '금지어 사전' }

export default async function AdminBannedWordsPage() {
  // 적발 횟수가 계속 바뀌므로 열 때마다 읽습니다.
  await connection()
  const { words, builtIn, dbError } = await getBannedWords()

  return <BannedWordsManager initialWords={words} builtIn={builtIn} dbError={dbError} />
}
