import { connection } from 'next/server'
import { getSellerAccount } from '@/lib/catalog/sellerAccount.js'
import SellerSettings from './SellerSettings.jsx'
import '../../market.css'

export const metadata = {
  title: '판매자 정보',
  description: '상품마다 바뀌지 않는 정보를 한 번만 적어두는 화면입니다.',
}

export default async function SellerSettingsPage() {
  await connection()
  // 생산자 로그인이 붙기 전까지 1번 농가로 로그인한 것처럼 보여줍니다. 값은 DB(seller_profiles·farmers)에서 읽습니다.
  const account = await getSellerAccount().catch(() => null)
  if (!account) {
    return (
      <div className="mk mk-studio">
        <div className="mk-wrap">
          <p className="mk-panel">판매자 정보를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>
        </div>
      </div>
    )
  }
  return <SellerSettings initial={account.profile} farmer={account.farmer} />
}
