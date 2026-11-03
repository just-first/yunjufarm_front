import { redirect } from 'next/navigation'
import { getSellerUser } from '@/lib/auth/serverSession.js'

// /seller, /seller/settings를 서버에서 보호합니다(둘 다 이 레이아웃 아래에 있어 하나로
// 같이 막힙니다). 화면이 실제로 렌더링되기 전에 막는 것이라 "로그인 버튼이 안 보인다"
// 수준이 아니라 서버가 데이터 자체를 안 돌려줍니다.
//
// 구매자·판매자는 같은 로그인(상단바 모달)을 쓰고 전용 로그인 화면이 없어서, 관리자의
// /admin/login과 달리 홈('/')으로 돌려보냅니다. 홈에는 이 가드가 없으므로 다시 /seller로
// 튕겨올 일이 없는 한 리다이렉트가 반복되지 않습니다.
//
// 화면(SellerStudio 등)은 그대로 두고 통과만 시킵니다 — UI·데이터는 이번 단계에서
// 손대지 않습니다.
export default async function SellerLayout({ children }) {
  const seller = await getSellerUser()
  if (!seller) redirect('/')

  return children
}
