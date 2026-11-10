import { connection } from 'next/server'
import PageHero from '@/components/PageHero.jsx'
import { getSupportContent } from '@/lib/content/support.js'
import SupportBoard from './SupportBoard.jsx'

export const metadata = {
  title: '고객센터',
  description: '공지사항과 자주 묻는 질문을 확인하거나 1:1 문의를 남겨주세요.',
}

// 공지·FAQ는 관리자가 고치면 바로 보이도록 열 때마다 DB에서 읽습니다.
export default async function SupportPage() {
  await connection()
  const { notices, faqs, failed } = await getSupportContent()
  return (
    <>
      <PageHero
        eyebrow="Customer Center"
        title="고객센터"
        description="궁금한 점이 있으신가요? 공지사항과 자주 묻는 질문을 확인하거나 1:1 문의를 남겨주세요."
      />
      <SupportBoard notices={notices} faqs={faqs} failed={failed} />
    </>
  )
}
