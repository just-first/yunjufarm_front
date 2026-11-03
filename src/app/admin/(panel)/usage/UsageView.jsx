'use client'

import Link from 'next/link'
import { num, won } from '../_ui/format.js'
import { Badge, BarList, PageHead, StatRow } from '../_ui/ui.jsx'

const usd = (v) => `$${v.toFixed(2)}`

function BudgetPanel({ usage }) {
  const { monthlyBudget, warnAt, projectedCost, cost } = usage
  const ratio = projectedCost / monthlyBudget
  const warn = ratio >= warnAt
  // 예산을 넘는 예상치도 표시할 수 있게 막대 끝을 예산의 120%로 잡습니다.
  const scale = Math.max(1.2, ratio)
  const toWidth = (r) => `${(Math.min(r, scale) / scale) * 100}%`

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>월 예산 대비 예상 비용</h2>
        {warn ? <Badge tone="orange">예산 {Math.round(warnAt * 100)}% 넘음</Badge> : <Badge tone="green">여유 있음</Badge>}
      </div>
      <div className="usage-budget" role="img" aria-label={`월 예산의 ${Math.round(ratio * 100)}% 예상`}>
        <span className="usage-budget__used" style={{ width: toWidth(cost.monthKrw / monthlyBudget) }} />
        <span className={`usage-budget__projected ${warn ? 'is-warn' : ''}`} style={{ width: toWidth(ratio) }} />
        <span className="usage-budget__line" style={{ left: toWidth(warnAt) }}>
          <span>경고 {Math.round(warnAt * 100)}%</span>
        </span>
        <span className="usage-budget__line is-budget" style={{ left: toWidth(1) }}>
          <span>예산</span>
        </span>
      </div>
      <ul className="usage-legend">
        <li>
          <span className="usage-legend__dot" /> 지금까지 {won(cost.monthKrw)}
        </li>
        <li>
          <span className={`usage-legend__dot is-projected ${warn ? 'is-warn' : ''}`} /> 월말 예상 {won(projectedCost)}
        </li>
        <li>월 예산 {won(monthlyBudget)}</li>
      </ul>
      <p className="admin-panel__note">
        월말 예상 비용이 예산의 {Math.round(warnAt * 100)}%를 넘으면 <Link href="/admin">대시보드</Link>의 &ldquo;AI 월
        사용량 경고&rdquo;에 표시됩니다. 예산·환율은 .env.local의 AI_MONTHLY_BUDGET_KRW · AI_USD_KRW로 바꿉니다.
      </p>
    </section>
  )
}

export default function UsageView({ usage, dbError }) {
  if (!usage) {
    return (
      <>
        <PageHead title="사용량" desc="AI 호출 수와 실제 비용을 확인합니다." />
        <p className="admin-mock" role="alert">
          <strong>사용량을 불러오지 못했습니다.</strong> {dbError}
        </p>
      </>
    )
  }

  const { cost, projectedCost, monthlyBudget } = usage
  const ratio = projectedCost != null ? projectedCost / monthlyBudget : null

  return (
    <>
      <PageHead
        title="사용량"
        desc="상추봇 상담과 생산자용 AI 기능(상품 문구·표시사항 읽기·레시피)의 호출 수, OpenRouter에 실제로 청구된 비용을 확인합니다."
      />
      {usage.costError && (
        <p className="admin-mock" role="alert">
          <strong>OpenRouter 비용을 불러오지 못했습니다.</strong> 호출 수만 보여줍니다. ({usage.costError})
        </p>
      )}

      <StatRow
        stats={[
          { label: '이번 달 AI 호출', value: `${num(usage.monthCalls)}회`, hint: usage.monthLabel },
          {
            label: '이번 달 비용',
            value: cost ? won(cost.monthKrw) : '-',
            hint: cost ? `${usd(cost.monthUsd)} · 오늘 ${won(cost.todayKrw)}` : '비용을 읽지 못함',
          },
          {
            label: '월말 예상 비용',
            value: projectedCost != null ? won(projectedCost) : '-',
            hint: ratio != null ? `월 예산 ${won(monthlyBudget)}의 ${Math.round(ratio * 100)}%` : `월 예산 ${won(monthlyBudget)}`,
            tone: ratio != null && ratio >= usage.warnAt ? 'orange' : undefined,
          },
          {
            label: '지난달 AI 호출',
            value: `${num(usage.lastMonthCalls)}회`,
            hint: `이번 달 예상 ${num(usage.projectedCalls)}회`,
          },
        ]}
      />

      {cost && <BudgetPanel usage={usage} />}

      <section className="admin-panel">
        <h2>최근 14일 AI 호출 수</h2>
        <BarList
          items={usage.daily.map((d) => ({ label: d.date, value: d.calls }))}
          format={(v) => `${num(v)}회`}
        />
        <p className="admin-panel__note">
          한국 날짜 기준이며 오늘({usage.todayKey})은 지금까지의 호출 수입니다. 상추봇이 저장된 답변으로 응답한 경우는 비용이
          들지 않아 빼고 셉니다.
        </p>
      </section>

      <section className="admin-panel">
        <h2>기능별 호출 수</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>기능</th>
                <th className="admin-table__num">이번 달</th>
                <th className="admin-table__num">지난달</th>
              </tr>
            </thead>
            <tbody>
              {usage.features.map((f) => (
                <tr key={f.key}>
                  <td>{f.label}</td>
                  <td className="admin-table__num">{num(usage.month[f.key])}회</td>
                  <td className="admin-table__num">{num(usage.lastMonth[f.key])}회</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {cost && (
          <p className="admin-panel__note">
            OpenRouter 키 누적 사용 {usd(cost.totalUsd)}
            {cost.limitUsd != null && ` · 충전 한도 ${usd(cost.limitUsd)} 중 남은 금액 ${usd(cost.remainingUsd ?? 0)}`}
            {` · 환율 ${num(usage.usdKrw)}원/달러로 계산`}
          </p>
        )}
      </section>
    </>
  )
}
