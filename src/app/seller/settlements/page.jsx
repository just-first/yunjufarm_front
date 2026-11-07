import SellerSettlements from './SellerSettlements.jsx'
import '../../market.css'

export const metadata = {
  title: '정산 내역',
  description: '정산 예정·지급 내역을 보고 정산 받을 계좌를 등록하는 화면입니다.',
}

// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다. 데이터는 화면에서 /api/seller/settlements로 읽습니다.
export default function SellerSettlementsPage() {
  return <SellerSettlements />
}
