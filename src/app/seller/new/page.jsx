import { connection } from 'next/server'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { getSellerAccountFor } from '@/lib/catalog/sellerAccount.js'
import SellerWizard from './SellerWizard.jsx'
import '../../market.css'
import './wizard.css'

// 단계별 상품 등록. 새 상품은 모두 이 화면에서 올리고, 고치기는 같은 화면을 /seller/edit/[id]에서 씁니다.
export const metadata = {
  title: '상품 등록',
  robots: { index: false },
}

export default async function SellerWizardPage() {
  await connection()

  // 로그인·seller 권한은 src/app/seller/layout.jsx가 이미 확인했습니다.
  const user = await getSellerUser()
  const account = user
    ? await getSellerAccountFor(user.id).catch((error) => {
        console.error('[seller/new] 판매자 정보를 읽지 못했습니다', error.message)
        return null
      })
    : null
  if (!account) {
    return (
      <div className="mk mk-studio">
        <div className="mk-wrap">
          <p className="mk-panel">판매자 계정에 연결된 농가 정보를 불러오지 못했어요. 새로고침해도 계속되면 관리자에게 문의해 주세요.</p>
        </div>
      </div>
    )
  }

  return <SellerWizard farmer={account.farmer} profile={account.profile} />
}
