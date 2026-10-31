import { farmers } from '@/data/farmers.js'
import { sellerProfile } from '@/data/sellerProfile.js'
import SellerSettings from './SellerSettings.jsx'
import '../../market.css'

export const metadata = {
  title: '판매자 정보',
  description: '상품마다 바뀌지 않는 정보를 한 번만 적어두는 화면입니다.',
}

export default function SellerSettingsPage() {
  // 생산자 로그인이 붙기 전까지 첫 번째 농가로 로그인한 것처럼 보여줍니다.
  return <SellerSettings initial={sellerProfile} farmer={farmers[0]} />
}
