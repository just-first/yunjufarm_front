import { requireUser } from '@/lib/auth/serverSession.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import MyPageView from './MyPageView.jsx'
import '../market.css'

export const metadata = { title: '마이페이지' }

// 로그인하지 않았으면 홈으로 보내 로그인 창을 엽니다(로그인하면 다시 이 화면으로).
export default async function MyPage() {
  await requireUser('/mypage')
  // 배송 안내의 발송 요일·마감 시각은 관리자 설정값입니다.
  return <MyPageView shipping={await getShippingDefaults()} />
}
