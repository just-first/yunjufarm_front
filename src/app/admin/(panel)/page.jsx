import Link from 'next/link'
import { getAlerts } from '@/lib/admin/alerts.js'
import { requireAdmin } from '@/lib/admin/dal.js'

export const metadata = { title: '대시보드' }

export default async function AdminDashboardPage() {
  const admin = await requireAdmin()
  const alerts = await getAlerts()

  const pending = alerts.filter((a) => a.count > 0)
  const total = pending.reduce((sum, a) => sum + a.count, 0)
  const notConnected = alerts.filter((a) => a.count === null)

  return (
    <>
      <header className="admin-head">
        <h1>안녕하세요, {admin.name}님</h1>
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
        <h2>
          통계 <span className="admin-badge">2차</span>
        </h2>
        <p className="admin-panel__note">기간별·판매자별 매출, 인기 상품, 설문 응답 통계가 표시될 자리입니다.</p>
      </section>
    </>
  )
}
