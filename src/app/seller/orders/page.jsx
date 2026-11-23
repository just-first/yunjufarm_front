import SellerOrders from './SellerOrders.jsx'
import '../../market.css'
import '../import/import.css' // 엑셀 발송 결과 표 (ShipExcel.jsx)

export const metadata = {
  title: '주문 확인',
  description: '내 상품 주문을 확인하고 송장을 넣어 발송 처리하는 화면입니다.',
}

// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다. 목록은 화면에서 /api/seller/orders로 읽습니다.
export default function SellerOrdersPage() {
  return <SellerOrders />
}
