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
        {stats.bySeller.length ? (
          <BarList items={stats.bySeller.map((s) => ({ label: s.name, value: s.amount }))} format={won} />
        ) : (
          <p className="admin-panel__note">이번 달 결제된 주문이 아직 없습니다.</p>
        )}
      </div>
      <div>
        <h3 className="dash-subhead">인기 상품 TOP 5 (최근 30일)</h3>
        {stats.topProducts.length === 0 && <p className="admin-panel__note">최근 30일 판매가 아직 없습니다.</p>}
        <div className="admin-table-wrap" hidden={!stats.topProducts.length}>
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
        {/* 설문은 실제 응답 수입니다. 진행 중인 설문을 모두 보여 줍니다. 여러 개 고르는 설문은 한 사람이 여러 표를 낼 수 있어요. */}
        {stats.surveys?.length ? (
          stats.surveys.map((survey) => (
            <div key={survey.id}>
              <h3 className="dash-subhead">설문 응답 · {survey.question}</h3>
              <BarList
                items={survey.options.map((o) => ({ label: o.label, value: o.count }))}
                format={(n) => `${num(n)}${survey.type === 'multiple' ? '표' : '명'}`}
              />
            </div>
          ))
        ) : (
          <>
            <h3 className="dash-subhead">설문 응답</h3>
            <p className="admin-panel__note">진행 중인 설문이 없습니다. 콘텐츠 관리 → 설문에서 켜면 응답 수가 보입니다.</p>
          </>
        )}
      </div>
    </div>
  )
}
