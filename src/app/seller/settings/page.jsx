import { connection } from 'next/server'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { getSellerAccountFor } from '@/lib/catalog/sellerAccount.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import SellerSettings from './SellerSettings.jsx'
import '../../market.css'

export const metadata = {
  title: '판매자 정보',
  description: '상품마다 바뀌지 않는 정보를 한 번만 적어두는 화면입니다.',
}

export default async function SellerSettingsPage() {
  await connection()
  // src/app/seller/layout.jsx가 로그인·seller 권한을 이미 확인했습니다. 본인 농가만 DB(seller_profiles·farmers)에서 읽습니다.
  const user = await getSellerUser()
  const [account, shippingDefaults] = await Promise.all([
    user ? getSellerAccountFor(user.id).catch(() => null) : null,
    // 배송비 칸 옆에 참고로 보여 줄 사이트 기본값. 못 읽어도 화면은 엽니다.
    getShippingDefaults().catch(() => null),
  ])
  if (!account) {
    return (
      <div className="mk mk-studio">
        <div className="mk-wrap">
          <p className="mk-panel">판매자 정보를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>
        </div>
      </div>
    )
  }
  return <SellerSettings initial={account.profile} farmer={account.farmer} shippingDefaults={shippingDefaults} />
}
