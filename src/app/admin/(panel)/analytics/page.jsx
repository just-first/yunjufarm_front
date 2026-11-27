import { connection } from 'next/server'
import { getTrafficReport } from '@/lib/admin/traffic.js'
import TrafficReport from './TrafficReport.jsx'

export const metadata = { title: '유입·전환 분석' }

// 관리자 → 유입·전환 분석. 방문 기록(site_visits)으로 계산합니다. (src/lib/admin/traffic.js)
export default async function AdminAnalyticsPage({ searchParams }) {
  await connection()
  const { days } = await searchParams
  const report = await getTrafficReport(days === '30' ? 30 : 7).catch((error) => {
    console.error('[admin] 유입·전환 분석을 읽지 못했습니다', error.message)
    return null
  })
  if (!report || report.missing) {
    return (
      <p className="admin-mock" role="alert">
        <strong>방문 기록을 읽지 못했습니다.</strong> {report?.missing ? '방문 기록 표(0032_site_visits.sql)를 먼저 적용해야 합니다.' : '잠시 후 새로고침해 주세요.'}
      </p>
    )
  }
  return <TrafficReport report={report} />
}
