import Link from 'next/link'
import { connection } from 'next/server'
import { getAlerts } from '@/lib/admin/alerts.js'
import { getSalesStats } from '@/lib/admin/repo.js'
import { getTrafficSources, getVisitStats } from '@/lib/admin/visits.js'
import DashboardStats from './DashboardStats.jsx'
import VisitStats from './VisitStats.jsx'
import TrafficSources from './TrafficSources.jsx'
import './dashboard.css'

export const metadata = { title: '대시보드' }

export default async function AdminDashboardPage() {
  // 처리할 일 건수(DB·AI 사용량)는 열 때마다 읽습니다.
  await connection()
  const [alerts, stats, visits, traffic] = await Promise.all([getAlerts(), getSalesStats(), getVisitStats(), getTrafficSources().catch(() => null)])

  const pending = alerts.filter((a) => a.count > 0)
  const total = pending.reduce((sum, a) => sum + a.count, 0)

  return (
    <>
      <header className="admin-head">
        <h1>대시보드</h1>
        <p>{total > 0 ? `처리할 일 ${total}건` : '처리할 일 없음'}</p>
      </header>

      <section className="admin-panel">
        <h2>처리할 일</h2>
        <ul className="admin-inbox">
          {alerts.map((a) => (
            <li key={a.key}>
              <Link href={a.href} className={`admin-inbox__item ${a.count > 0 ? 'is-pending' : ''}`}>
                <span className="admin-inbox__label">{a.label}</span>
                <span className="admin-inbox__count">
                  {a.failed ? '조회 실패' : a.count === null ? '연결 전' : `${a.count}건`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="admin-panel">
        <h2>방문자</h2>
        <VisitStats data={visits} />
      </section>

      {traffic && (
        <section className="admin-panel">
          <h2>유입 경로</h2>
          <TrafficSources data={traffic} />
        </section>
      )}

      <section className="admin-panel">
        <h2>통계</h2>
        {stats.failed ? (
          <p className="admin-mock admin-mock--inline" role="alert">
            <strong>매출 통계를 읽지 못했습니다.</strong> 잠시 후 새로고침해 주세요.
          </p>
        ) : (
          <p className="admin-panel__note">
            환불 차감 · <Link href="/admin/payments">수수료 수익 →</Link>
          </p>
        )}
        <DashboardStats stats={stats} />
      </section>
    </>
  )
}
