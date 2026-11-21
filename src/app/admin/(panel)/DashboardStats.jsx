'use client'

// 대시보드 통계 블록: 매출 분석(그래프·상점 순위·상품 랭킹) + 설문 응답.
// BarList에 표시 함수(format)를 넘겨야 해서 클라이언트 컴포넌트로 둡니다.
import { num } from './_ui/format.js'
import { BarList } from './_ui/ui.jsx'
import SalesAnalytics from './SalesAnalytics.jsx'

export default function DashboardStats({ stats }) {
  return (
    <>
      {stats.analytics && <SalesAnalytics data={stats.analytics} />}
      <div className="admin-grid admin-grid--two dash-surveys">
        <div>
          {/* 설문은 실제 응답 수입니다. 진행 중인 설문을 모두 보여 줍니다. 여러 개 고르는 설문은 한 사람이 여러 표를 낼 수 있어요. */}
          {stats.surveys?.length ? (
            stats.surveys.map((survey) => (
              <div key={survey.id}>
                <h3 className="dash-subhead">설문 응답 · {survey.question}</h3>
                <BarList
                  items={survey.options.map((o) => ({
                    label: o.label,
                    value: o.count,
                  }))}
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
    </>
  )
}
