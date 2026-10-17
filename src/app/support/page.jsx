import PageHero from '@/components/PageHero.jsx'
import SupportBoard from './SupportBoard.jsx'

export const metadata = {
  title: '고객센터',
  description: '공지사항과 자주 묻는 질문을 확인하거나 1:1 문의를 남겨주세요.',
}

export default function SupportPage() {
  return (
    <>
      <PageHero
        eyebrow="Customer Center"
        title="고객센터"
        description="궁금한 점이 있으신가요? 공지사항과 자주 묻는 질문을 확인하거나 1:1 문의를 남겨주세요."
      />
      <SupportBoard />
    </>
  )
}
