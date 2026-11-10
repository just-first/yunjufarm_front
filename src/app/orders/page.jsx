import { redirect } from 'next/navigation'

// 주문 내역은 마이페이지 안으로 옮겼습니다. 예전 주소로 들어와도 마이페이지로 보냅니다.
export default function OrdersPage() {
  redirect('/mypage#orders')
}
