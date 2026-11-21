import { redirect } from 'next/navigation'
import { getSellerUser } from '@/lib/auth/serverSession.js'

// /seller, /seller/settings를 서버에서 보호합니다(둘 다 이 레이아웃 아래에 있어 하나로
// 같이 막힙니다). 화면이 실제로 렌더링되기 전에 막는 것이라 "로그인 버튼이 안 보인다"
// 수준이 아니라 서버가 데이터 자체를 안 돌려줍니다.
//
// 승인된 판매자가 아니면(비로그인·구매자·승인 대기·반려·정지) 입점 신청 화면으로 보냅니다.
// 그 화면이 상태에 맞는 안내(로그인·신청서·접수됨·정지 사유)를 보여 줍니다.

// 판매자 센터는 검색 결과에 나오지 않게 합니다.
export const metadata = { robots: { index: false, follow: false } }

export default async function SellerLayout({ children }) {
  const seller = await getSellerUser()
  if (!seller) redirect('/seller-apply')

  return children
}
