import Link from 'next/link'
import { Empty, PageHead, StatRow } from '../_ui/ui.jsx'
import { num } from '../_ui/format.js'
import './traffic.css'

// 관리자 → 유입·전환 분석 화면. 숫자는 src/lib/admin/traffic.js summarizeTraffic가 만듭니다. (시연 페이지도 같은 부품)
const pct = (r) => `${(r * 100).toFixed(1)}%`

export default function TrafficReport({ report, base = '/admin/analytics', note }) {
  const { days, visitors, orders, rate, funnel, rates, worst, sources, best } = report
  const top = funnel[0]?.count || 1

  return (
    <>
      <PageHead
        title="유입·전환 분석"
        desc="손님이 어디서 들어와서, 어느 단계에서 빠져나가고, 어떤 경로가 주문으로 이어지는지 봅니다."
        actions={
          <nav className="tr-period" aria-label="기간">
            {[7, 30].map((d) => (
              <Link key={d} href={`${base}?days=${d}`} aria-current={days === d ? 'page' : undefined}>
                {d === 7 ? '최근 7일' : '30일'}
              </Link>
            ))}
          </nav>
        }
      />
      {note}

      <StatRow
        stats={[
          { label: '방문자', value: `${num(visitors)}명`, hint: '하루 단위로 센 방문자' },
          { label: '주문', value: `${num(orders)}건`, hint: '결제 완료 화면까지 간 방문' },
          { label: '전환율', value: pct(rate), hint: '방문자 중 결제한 비율' },
          { label: '가장 잘 사는 경로', value: best?.label ?? '-', hint: best ? `전환율 ${pct(best.rate)}` : '방문 5명 이상인 경로 중' },
        ]}
      />

      {visitors === 0 ? (
        <section className="admin-panel">
          <Empty>이 기간에 기록된 방문이 없습니다.</Empty>
        </section>
      ) : (
        <>
          <div className="tr-grid">
            <section className="admin-panel" aria-labelledby="tr-in">
              <h2 id="tr-in" className="admin-panel__title">
                어디서 들어왔나
              </h2>
              {/* 관리자 공통 막대 모양(admin-bars)을 그대로 씁니다. 서버에서 그려 숫자 형식을 바로 넣습니다. */}
              <ul className="admin-bars">
                {sources.map((src) => (
                  <li key={src.label} className="admin-bars__row">
                    <span className="admin-bars__label">{src.label}</span>
                    <span className="admin-bars__track">
                      <span className="admin-bars__fill" style={{ width: `${(src.visitors / (sources[0]?.visitors || 1)) * 100}%` }} />
                    </span>
                    <span className="admin-bars__value">
                      {num(src.visitors)}명 · {pct(src.share)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="admin-panel" aria-labelledby="tr-out">
              <h2 id="tr-out" className="admin-panel__title">
                어디서 빠져나가나
              </h2>
              <ol className="tr-funnel">
                {funnel.map((s, i) => (
                  <li key={s.key}>
                    <span className="tr-funnel__label">{s.label}</span>
                    <span className="tr-funnel__track">
                      <span className="tr-funnel__fill" style={{ width: `${Math.max((s.count / top) * 100, 4)}%` }}>
                        {num(s.count)}
                      </span>
                    </span>
                    <span className="tr-funnel__rate">
                      {i === 0 ? '' : rates[i - 1].rate == null ? '-' : <><strong>{pct(rates[i - 1].rate)}</strong> 넘어감</>}
                    </span>
                  </li>
                ))}
              </ol>
              {worst && (
                <p className="admin-panel__note">
                  {worst.from} → {worst.to}에서 가장 많이 빠짐 ({pct(worst.rate)}만 넘어감)
                </p>
              )}
            </section>
          </div>

          <section className="admin-panel" aria-labelledby="tr-src">
            <div className="tr-head">
              <h2 id="tr-src" className="admin-panel__title">
                경로별 주문
              </h2>
              <span className="tr-hint">
                링크에 <code>?utm_source=instagram</code>처럼 붙여 공유하면 경로가 나뉩니다
              </span>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>경로</th>
                    <th className="tr-num">방문자</th>
                    <th className="tr-num">주문</th>
                    <th className="tr-num">전환율</th>
                  </tr>
                </thead>
                <tbody>
                  {sources.map((s) => (
                    <tr key={s.label}>
                      <td>{s.label}</td>
                      <td className="tr-num">{num(s.visitors)}명</td>
                      <td className="tr-num">{num(s.orders)}건</td>
                      <td className="tr-num">
                        <strong>{pct(s.rate)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}
