import SellerVat from './SellerVat.jsx'
import '../../market.css'

export const metadata = {
  title: '부가세 자료',
  description: '우리 사이트에서 판 금액을 과세·면세, 카드·현금영수증으로 나눠 보고 엑셀로 받는 화면입니다.',
}

// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다. 데이터는 화면에서 /api/seller/vat로 읽습니다.
export default function SellerVatPage() {
  return <SellerVat />
}
