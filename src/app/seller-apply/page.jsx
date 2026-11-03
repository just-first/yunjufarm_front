import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { getSellerUser, getServerUser } from '@/lib/auth/serverSession.js'
import { getSellerApplication } from '@/lib/catalog/sellerApply.js'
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

  const application = user ? await getSellerApplication(user.id).catch(() => null) : null
  return <SellerApplyForm loggedIn={Boolean(user)} initial={application} />
}
