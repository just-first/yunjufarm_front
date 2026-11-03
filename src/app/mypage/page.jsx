import { requireUser } from '@/lib/auth/serverSession.js'
import MyPageView from './MyPageView.jsx'
import '../market.css'

export const metadata = { title: '마이페이지' }

// 로그인하지 않았으면 홈으로 보내 로그인 창을 엽니다(로그인하면 다시 이 화면으로).
export default async function MyPage() {
  await requireUser('/mypage')
  return <MyPageView />
}
