import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { getSellerAccountFor } from '@/lib/catalog/sellerAccount.js'
import { findSellerProduct } from '@/lib/catalog/sellerProducts.js'
import SellerWizard from '../../new/SellerWizard.jsx'
import '../../../market.css'
import '../../new/wizard.css'

// 상품 고치기. 단계별 등록 화면(SellerWizard)에 저장된 상품을 불러와 아무 단계로나 가서 고칩니다.
// 아직 이 화면에 없는 기능(라벨 사진 읽기 등)은 예전 고치기 화면(/seller?edit=상품 id)에서 합니다.
export const metadata = {
  title: '상품 고치기',
  robots: { index: false },
}

export default async function SellerEditPage({ params }) {
  await connection()
  const { id } = await params

  // 로그인·seller 권한은 src/app/seller/layout.jsx가 이미 확인했습니다. 상품은 본인 것만 엽니다.
  const user = await getSellerUser()
  const [account, product] = user
    ? await Promise.all([
        getSellerAccountFor(user.id).catch((error) => {
          console.error('[seller/edit] 판매자 정보를 읽지 못했습니다', error.message)
          return null
        }),
        findSellerProduct(id).catch((error) => {
          console.error('[seller/edit] 상품을 읽지 못했습니다', error.message)
          return null
        }),
      ])
    : [null, null]
  if (!account) {
    return (
      <div className="mk mk-studio">
        <div className="mk-wrap">
          <p className="mk-panel">판매자 계정에 연결된 농가 정보를 불러오지 못했어요. 새로고침해도 계속되면 관리자에게 문의해 주세요.</p>
        </div>
      </div>
    )
  }
  if (!product || product.seller_id !== user.id) notFound()

  return <SellerWizard farmer={account.farmer} profile={account.profile} product={product} />
}
