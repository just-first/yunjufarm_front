import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { getSellerUser, getServerUser } from '@/lib/auth/serverSession.js'
import { getSellerApplication } from '@/lib/catalog/sellerApply.js'
import { getDefaultCommissionRate, getOrderRules } from '@/lib/settings/site.js'
import SellerApplyForm from './SellerApplyForm.jsx'
import '../market.css'

export const metadata = {
  title: '입점 신청',
  description: '윤주 로컬마켓에 생산자로 입점을 신청합니다.',
}

// 판매자가 아닌 사람이 /seller에 오면 여기로 옵니다(src/app/seller/layout.jsx).
// 로그인한 구매자만 신청할 수 있고, 관리자가 승인하면 /seller(생산자 센터)가 열립니다.
export default async function SellerApplyPage() {
  await connection()
  const user = await getServerUser()
  if (user && (await getSellerUser())) redirect('/seller')

  // 판매 조건(수수료율·구매 확정 기준일)은 관리자 설정 값을 그대로 보여 줍니다. 못 읽으면 기본값.
  const [application, rate, rules] = await Promise.all([
    user ? getSellerApplication(user.id).catch(() => null) : null,
    getDefaultCommissionRate().catch(() => 10),
    getOrderRules().catch(() => ({ autoConfirmDays: 7 })),
  ])
  return (
    <SellerApplyForm
      loggedIn={Boolean(user)}
      initial={application}
      terms={{ rate, autoConfirmDays: rules.autoConfirmDays }}
    />
  )
}
