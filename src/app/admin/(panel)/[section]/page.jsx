import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/dal.js'
import { findMenu } from '../../menu.js'
import ComingSoon from '../ComingSoon.jsx'

// 전용 폴더(예: settings/)가 없는 메뉴는 모두 이 화면으로 열립니다.
export async function generateMetadata({ params }) {
  const { section } = await params
  return { title: findMenu(section)?.label ?? '관리자' }
}

export default async function AdminSectionPage({ params }) {
  await requireAdmin()
  const { section } = await params
  const menu = findMenu(section)
  if (!menu) notFound()

  return <ComingSoon menu={menu} />
}
