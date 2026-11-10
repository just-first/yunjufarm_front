import { connection } from 'next/server'
import { getContent } from '@/lib/admin/repo.js'
import ContentManager from './ContentManager.jsx'
import './content.css'

export const metadata = { title: '콘텐츠 관리' }

export default async function AdminContentPage() {
  // 정책 문서는 DB에서 읽으므로 빌드 때 미리 만들지 않고 열 때마다 읽습니다.
  await connection()
  const content = await getContent()

  return <ContentManager initial={content} />
}
