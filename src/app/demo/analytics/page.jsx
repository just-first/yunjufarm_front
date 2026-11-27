import { notFound } from 'next/navigation'
import TrafficReport from '@/app/admin/(panel)/analytics/TrafficReport.jsx'
import { summarizeTraffic } from '@/lib/admin/traffic.js'
import '@/app/admin/admin.css'

// '유입·전환 분석' 시연 페이지. 로그인·DB 없이 목데이터 방문 기록으로 관리자 화면과 같은 부품을 그립니다.
// 실제 화면(/admin/analytics)은 같은 계산(summarizeTraffic)에 site_visits 표의 기록을 넣습니다.
// 개발 서버(next dev)에서만 열리고, 배포하면 404입니다.
export const metadata = { title: '유입·전환 분석 시연', robots: { index: false } }

// 경로별 [이름, referrer_host, 방문자, 결제한 사람]
const SOURCES = [
  ['네이버 검색', 'search.naver.com', 412, 22],
  ['바로 들어옴', null, 268, 10],
  ['인스타그램', 'utm:instagram', 131, 6],
  ['카카오톡 공유', 'utm:kakao', 104, 11],
  ['구글 검색', 'www.google.com', 76, 3],
  ['기타', 'example.org', 39, 0],
]
// 결제하지 않은 사람이 어디까지 갔는지: 주문서까지 20명, 장바구니까지 95명, 상품 보기까지 451명, 나머지는 첫 화면만
const STOP = [
  ['order', 20],
  ['cart', 95],
  ['product', 451],
]
const PATHS = { product: '/products/de000001', cart: '/cart', order: '/order', paid: '/order/complete' }
const UPTO = { paid: ['product', 'cart', 'order', 'paid'], order: ['product', 'cart', 'order'], cart: ['product', 'cart'], product: ['product'], visit: [] }

function mockRows() {
  // 결제 안 한 사람의 도달 단계를 순서대로 나눠 줍니다(경로와 무관하게 골고루).
  const stops = STOP.flatMap(([step, n]) => Array(n).fill(step))
  const rows = []
  let id = 0
  for (const [, host, visitors, paid] of SOURCES) {
    for (let i = 0; i < visitors; i++) {
      const visitor = `v${id++}`
      const reached = i < paid ? 'paid' : (stops.shift() ?? 'visit')
      const day = `2026-11-${String(20 + (id % 7)).padStart(2, '0')}`
      rows.push({ day, visitor, path: '/', referrer_host: host, visited_at: `${day}T10:00:00Z` })
      UPTO[reached].forEach((step, k) => rows.push({ day, visitor, path: PATHS[step], referrer_host: null, visited_at: `${day}T10:0${k + 1}:00Z` }))
    }
  }
  return rows
}

export default function AnalyticsDemoPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  const report = { ...summarizeTraffic(mockRows()), days: 7 }
  return (
    <div className="admin-main" style={{ maxWidth: 1200, margin: '0 auto' }}>
      <TrafficReport
        report={report}
        base="/demo/analytics"
        note={
          <p className="admin-mock" role="note">
            <strong>시연용 화면입니다.</strong> 숫자는 목데이터이고, 실제 화면(관리자 → 손님 → 유입·전환 분석)은 같은 계산에 방문 기록을 넣습니다.
          </p>
        }
      />
    </div>
  )
}
