import { notFound } from 'next/navigation'
import { farmers } from '@/data/farmers.js'
import { sellerProfile } from '@/data/sellerProfile.js'
import SellerWizard from '@/app/seller/new/SellerWizard.jsx'
import '../../market.css'
import '../../seller/new/wizard.css'

// 단계별 상품 등록(/seller/new)을 로그인·판매자 승인 없이 보는 데모 경로입니다.
// /seller 레이아웃(판매자 인증) 바깥에 두고, DB 대신 src/data의 예시 농가·판매자 정보를 씁니다.
// demo라 사진 업로드·AI·저장 API를 부르지 않습니다.
// 개발 서버(next dev)에서만 열리고, 빌드해 배포하면 404입니다.
export const metadata = {
  title: '상품 등록 시안',
  robots: { index: false },
}

export default function SellerWizardDemoPage() {
  if (process.env.NODE_ENV !== 'development') notFound()

  const farmer = farmers.find((f) => f.id === 2) ?? farmers[0]
  return <SellerWizard farmer={farmer} profile={sellerProfile} demo />
}
