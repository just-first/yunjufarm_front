import 'server-only'

// 대시보드 "처리할 일" 알림함 항목.
// 일상 업무는 자동으로 처리되므로, 관리자는 여기 나온 예외만 처리하면 됩니다.
// 각 항목의 count()는 처리할 건수를 돌려줍니다. 아직 데이터가 연결되지 않았으면 null을 돌려주세요.
// 건수 계산은 repo.js의 alertCounts에 있습니다. (지금은 목데이터 기준)
import { alertCounts } from './repo.js'

export const ALERT_SOURCES = [
  {
    key: 'seller-applications',
    label: '입점 승인 대기',
    href: '/admin/sellers?status=pending',
    count: alertCounts.sellerApplications,
  },
  {
    key: 'refund-disputes',
    label: '분쟁 중인 환불',
    href: '/admin/orders?status=dispute',
    count: alertCounts.refundDisputes,
  },
  {
    key: 'reports',
    label: '신고된 상품·리뷰',
    href: '/admin/products?tab=reports',
    count: alertCounts.reports,
  },
  {
    key: 'seller-delays',
    label: '판매자 미응답 문의·미발송 주문',
    href: '/admin/inquiries?scope=seller-late',
    count: alertCounts.sellerDelays,
  },
  {
    key: 'price-crawl-failures',
    label: '시세 없는 상품',
    href: '/admin/products?tab=price',
    count: alertCounts.priceCrawlFailures,
  },
  {
    key: 'ai-usage',
    label: 'AI 월 사용량 경고',
    href: '/admin/usage',
    count: alertCounts.aiUsage,
  },
]

export async function getAlerts() {
  return Promise.all(
    ALERT_SOURCES.map(async ({ count, ...alert }) => {
      try {
        return { ...alert, count: await count() }
      } catch (error) {
        // 한 항목 조회가 실패해도 대시보드 전체가 깨지지 않게 합니다.
        console.error(`[admin alerts] ${alert.key} 조회 실패`, error)
        return { ...alert, count: null, failed: true }
      }
    }),
  )
}
