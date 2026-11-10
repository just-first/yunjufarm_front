import SellerInbox from './SellerInbox.jsx'
import '../../market.css'

export const metadata = {
  title: '문의·구매 후기함',
  description: '내 상품에 온 손님 문의에 답하고, 구매 후기에 답글을 다는 화면입니다.',
}

// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다. 목록은 화면에서 /api/seller/inbox로 읽습니다.
export default function SellerInboxPage() {
  return <SellerInbox />
}
