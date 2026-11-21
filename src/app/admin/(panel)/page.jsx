import Link from 'next/link'
import { connection } from 'next/server'
import { getAlerts } from '@/lib/admin/alerts.js'
import { getSalesStats } from '@/lib/admin/repo.js'
import { getVisitStats } from '@/lib/admin/visits.js'
import DashboardStats from './DashboardStats.jsx'
import VisitStats from './VisitStats.jsx'
import './dashboard.css'

export const metadata = { title: '대시보드' }

export default async function AdminDashboardPage() {
  // 처리할 일 건수(DB·AI 사용량)는 열 때마다 읽습니다.
  await connection()
  const [alerts, stats, visits] = await Promise.all([getAlerts(), getSalesStats(), getVisitStats()])

  const pending = alerts.filter((a) => a.count > 0)
  const total = pending.reduce((sum, a) => sum + a.count, 0)
  const notConnected = alerts.filter((a) => a.count === null)

  return (
    <>
      <header className="admin-head">
        <h1>관리자 대시보드</h1>
        <p>
          {total > 0
            ? `처리할 일이 ${total}건 있습니다.`
            : notConnected.length === alerts.length
              ? '아직 연결된 데이터가 없습니다. 메뉴 기능이 만들어지면 처리할 일이 여기에 모입니다.'
              : '지금은 처리할 일이 없습니다. 일상 업무는 자동으로 처리되고 있어요.'}
        </p>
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
        {notConnected.length > 0 && (
          <p className="admin-panel__note">
            &lsquo;연결 전&rsquo; 항목은 해당 메뉴의 데이터가 연결되면 건수가 표시됩니다. 처리할 일이 생기면
            이메일·알림톡으로도 알려드릴 예정입니다. (설정 &gt; 알림 수신자)
          </p>
        )}
      </section>

      <section className="admin-panel">
        <h2>방문자</h2>
        {!visits.missing && !visits.failed && (
          <p className="admin-panel__note">
            손님 화면을 연 기록입니다(관리자·생산자 센터·검색 로봇 제외). 같은 날 같은 기기는 한 사람으로 셉니다. 막대에 마우스를
            올리면 자세한 수가 보여요.
          </p>
        )}
        <VisitStats data={visits} />
      </section>

      <section className="admin-panel">
        <h2>통계</h2>
        {stats.failed ? (
          <p className="admin-mock admin-mock--inline" role="alert">
            <strong>매출 통계를 읽지 못했습니다.</strong> 잠시 후 새로고침해 주세요.
          </p>
        ) : (
          <p className="admin-panel__note">
            실제 주문 기준(환불 차감)입니다. 막대에 마우스를 올리면 자세한 금액이 보여요. 월별 수수료 수익은{' '}
            <Link href="/admin/payments">결제·수익 관리</Link>에서 볼 수 있어요.
          </p>
        )}
        <DashboardStats stats={stats} />
      </section>
    </>
  )
}
