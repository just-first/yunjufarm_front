'use client'

import { num } from './_ui/format.js'
import { BarList, StatRow } from './_ui/ui.jsx'

// 대시보드 '유입 경로': 어디서 들어왔는지(사람 기준), 단계별로 어디서 빠지는지, 경로별 주문, 많이 본 화면.
// 광고·공유 링크에 ?utm_source=instagram 처럼 붙이면 그 이름으로 따로 셉니다.
export default function TrafficSources({ data }) {
  if (!data) return null
  if (!data.visitors) return <p className="admin-panel__note">최근 {data.days}일 방문 기록 없음</p>
  const pct = (v) => `${num(v)}명 · ${Math.round((v / data.visitors) * 100)}%`
  const funnel = data.funnel ?? []
  return (
    <>
      <StatRow
        stats={[
          { label: `방문자 (${data.days}일)`, value: `${num(data.visitors)}명` },
          { label: '결제', value: `${num(data.orders)}건` },
          { label: '방문 → 결제', value: `${data.rate}%` },
          { label: '가장 많이 들어온 곳', value: data.sources[0]?.label ?? '-' },
        ]}
      />
      <div className="traffic-grid">
        <div>
          <h3>어디서 들어왔나</h3>
          <BarList items={data.sources} format={pct} />
        </div>
        <div>
          <h3>어디서 빠져나가나</h3>
          <ul className="traffic-funnel">
            {funnel.map((f, i) => (
              <li key={f.label}>
                <span>{f.label}</span>
                <span className="traffic-funnel__bar">
                  <span style={{ width: `${Math.max(2, (f.value / Math.max(1, funnel[0].value)) * 100)}%` }} />
                </span>
                <span className="traffic-funnel__num">
                  {num(f.value)}
                  {i > 0 && funnel[i - 1].value > 0 && <small> · {Math.round((f.value / funnel[i - 1].value) * 100)}%</small>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="traffic-grid">
        <div>
          <h3>경로별 주문</h3>
          {data.bySource ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>경로</th>
                    <th className="admin-table__num">방문자</th>
                    <th className="admin-table__num">주문</th>
                    <th className="admin-table__num">전환율</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bySource.map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td className="admin-table__num">{num(r.visitors)}</td>
                      <td className="admin-table__num">{num(r.orders)}</td>
                      <td className="admin-table__num">{r.rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-panel__note">DB 업데이트(0034) 후부터 집계</p>
          )}
        </div>
        <div>
          <h3>많이 본 화면</h3>
          <BarList items={data.pages} format={(v) => `${num(v)}회`} />
        </div>
      </div>
    </>
  )
}
