'use client'

// 대시보드 통계 블록. BarList에 표시 함수(format)를 넘겨야 해서 클라이언트 컴포넌트로 둡니다.
import { num, won } from './_ui/format.js'
import { BarList } from './_ui/ui.jsx'

export default function DashboardStats({ stats }) {
  return (
    <div className="admin-grid admin-grid--two">
      <div>
        <h3 className="dash-subhead">주간 매출</h3>
        <BarList items={stats.weekly.map((w) => ({ label: w.label, value: w.amount }))} format={won} />
      </div>
      <div>
        <h3 className="dash-subhead">판매자별 이번 달 매출</h3>
        <BarList items={stats.bySeller.map((s) => ({ label: s.name, value: s.amount }))} format={won} />
      </div>
      <div>
        <h3 className="dash-subhead">인기 상품 TOP 5 (최근 30일)</h3>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>상품</th>
                <th>판매자</th>
                <th className="admin-table__num">30일 판매</th>
              </tr>
            </thead>
            <tbody>
              {stats.topProducts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>{p.sellerName}</td>
                  <td className="admin-table__num">{num(p.sold30d)}개</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 className="dash-subhead">설문 응답 · {stats.survey.question}</h3>
        <BarList
          items={stats.survey.options.map((label, i) => ({ label, value: stats.survey.responses[i] ?? 0 }))}
          format={(n) => `${num(n)}명`}
        />
      </div>
    </div>
  )
}
