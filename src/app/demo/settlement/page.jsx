import { notFound } from 'next/navigation'
import UpcomingBySeller from '@/app/admin/(panel)/settlements/UpcomingBySeller.jsx'
import SellTerms from '@/app/seller-apply/SellTerms.jsx'
import { nextPayoutDay } from '@/lib/admin/orders.js'
import '@/app/admin/admin.css'
import '../../market.css'

// '투명한 수수료와 빠른 정산' 시연 페이지. 로그인·DB 없이 목데이터로 두 화면을 보여 줍니다.
//   1) 관리자 → 정산 관리의 '판매자별 정산 예정 금액' 표 (src/app/admin/(panel)/settlements/UpcomingBySeller.jsx)
//   2) 입점 신청 페이지의 '판매 조건 · 수수료와 정산' 상자 (src/app/seller-apply/SellTerms.jsx)
// 실제 화면은 같은 부품에 DB 값을 넣습니다. 개발 서버(next dev)에서만 열리고, 배포하면 404입니다.
export const metadata = { title: '정산 시연', robots: { index: false } }

// 판매 금액(상품+배송비)·환불을 정하면 수수료와 지급 예정액은 실제 계산식과 같게 만듭니다.
function seller(sellerName, commissionRate, orders, sales, refunds, comingOrders, comingSales) {
  const commission = Math.round(((sales - refunds) * commissionRate) / 100)
  return {
    sellerId: sellerName,
    sellerName,
    commissionRate,
    ready: { orders, sales, refunds, commission, payout: sales - refunds - commission },
    coming: { orders: comingOrders, sales: comingSales },
  }
}

const MOCK = [
  seller('배꽃마루 과수원', 10, 18, 702_000, 39_000, 4, 156_000),
  seller('북면 햇살사과원', 10, 11, 238_900, 0, 2, 39_800),
  seller('입장 흙내음농가', 8, 9, 98_100, 8_900, 3, 26_700),
  seller('풍세 초록쌈농장', 10, 6, 85_400, 0, 0, 0),
  seller('윤주(주)농업회사법인', 10, 0, 0, 0, 3, 87_500),
].sort((a, b) => b.ready.payout - a.ready.payout || b.coming.sales - a.coming.sales)

export default function SettlementDemoPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  // 지급 예정일은 실제 화면과 같은 함수로 계산합니다. (어제까지로 정산 → 어제 + 7일, 한국 날짜)
  const payDay = nextPayoutDay()

  return (
    <div className="mk-wrap" style={{ padding: '32px 0 64px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 32 }}>
      <p className="admin-mock" role="note">
        <strong>시연용 화면입니다.</strong> 아래 숫자는 목데이터이고, 실제 화면은 같은 부품에 DB 값을 넣어 보여 줍니다.
      </p>

      <div>
        <h1 style={{ fontSize: '1.6rem', marginBottom: 12 }}>① 관리자 → 정산 관리</h1>
        <div className="admin-main" style={{ padding: 0 }}>
          <UpcomingBySeller upcoming={MOCK} payDay={payDay} />
        </div>
      </div>

      <div>
        <h1 style={{ fontSize: '1.6rem', marginBottom: 12 }}>② 입점 신청 페이지</h1>
        <div className="mk mk-studio" style={{ background: 'transparent' }}>
          <SellTerms rate={10} autoConfirmDays={7} />
        </div>
      </div>
    </div>
  )
}
