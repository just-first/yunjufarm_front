import { getSellers } from '@/lib/admin/repo.js'
import { payoutEnabled } from '@/lib/payments/tossPayout.js'
import { getSellerScores } from '@/lib/seller/score.js'
import SellersManager from './SellersManager.jsx'

export const metadata = { title: '판매자 관리' }

// 운영 점수(발송 지연·문의 응답·취소·환불, src/lib/seller/score.js)는 참고용이라 못 읽어도 목록은 엽니다.
async function readScores() {
  try {
    return await getSellerScores()
  } catch (error) {
    console.error('[admin] 판매자 운영 점수를 계산하지 못했습니다', error.message)
    return null
  }
}

export default async function AdminSellersPage({ searchParams }) {
  const [{ status }, { sellers, dbError }, scores] = await Promise.all([searchParams, getSellers(), readScores()])

  return (
    <SellersManager
      initialSellers={sellers}
      initialStatus={typeof status === 'string' ? status : 'all'}
      dbError={dbError}
      payoutEnabled={payoutEnabled()}
      scores={scores}
    />
  )
}
