import { requireAdmin } from '@/lib/admin/dal.js'
import { getContent } from '@/lib/admin/repo.js'
import ContentManager from './ContentManager.jsx'
import './content.css'

export const metadata = { title: '콘텐츠 관리' }

export default async function AdminContentPage() {
  await requireAdmin()
  const content = await getContent()

  return <ContentManager initial={content} />
}
