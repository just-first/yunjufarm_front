'use client'

import Link from 'next/link'
import { num, won } from '../_ui/format.js'
import { Badge, BarList, MockNotice, PageHead, StatRow } from '../_ui/ui.jsx'

export default function UsageView({ usage }) {
  const { monthlyBudget, warnAt, projectedCost } = usage
  const ratio = projectedCost / monthlyBudget
  const warn = ratio >= warnAt
  // 예산을 넘는 예상치도 표시할 수 있게 막대 끝을 예산의 120%로 잡습니다.
  const scale = Math.max(1.2, ratio)
  const toWidth = (r) => `${(Math.min(r, scale) / scale) * 100}%`

  return (
    <>
      <PageHead
        title={
          <>
            사용량 <Badge tone="blue">2차 오픈</Badge>
          </>
        }
        desc="챗봇의 일·월 AI 호출 수와 예상 비용을 확인합니다. 2차 오픈 메뉴로, 지금은 목데이터로 미리 보여줍니다."
      />
      <MockNotice />

      <StatRow
        stats={[
          { label: '이번 달 호출 수', value: `${num(usage.monthToDate)}회`, hint: '10월 1일 ~ 24일' },
          { label: '이번 달 비용', value: won(usage.monthToDateCost), hint: `호출당 평균 ${usage.costPerCall}원` },
          {
            label: '월말 예상 비용',
            value: won(projectedCost),
            hint: `월 예산 ${won(monthlyBudget)}의 ${Math.round(ratio * 100)}%`,
            tone: warn ? 'orange' : undefined,
          },
          {
            label: '지난달 호출 수',
            value: `${num(usage.lastMonth)}회`,
            hint: `이번 달 예상 ${num(usage.projectedCalls)}회`,
          },
        ]}
      />

      <section className="admin-panel">
        <div className="admin-panel__head">
          <h2>월 예산 대비 예상 비용</h2>
          {warn ? <Badge tone="orange">예산 {Math.round(warnAt * 100)}% 넘음</Badge> : <Badge tone="green">여유 있음</Badge>}
        </div>
        <div className="usage-budget" role="img" aria-label={`월 예산의 ${Math.round(ratio * 100)}% 예상`}>
          <span className="usage-budget__used" style={{ width: toWidth(usage.monthToDateCost / monthlyBudget) }} />
          <span
            className={`usage-budget__projected ${warn ? 'is-warn' : ''}`}
            style={{ width: toWidth(ratio) }}
          />
          <span className="usage-budget__line" style={{ left: toWidth(warnAt) }}>
            <span>경고 {Math.round(warnAt * 100)}%</span>
          </span>
          <span className="usage-budget__line is-budget" style={{ left: toWidth(1) }}>
            <span>예산</span>
          </span>
        </div>
        <ul className="usage-legend">
          <li>
            <span className="usage-legend__dot" /> 지금까지 {won(usage.monthToDateCost)}
          </li>
          <li>
            <span className={`usage-legend__dot is-projected ${warn ? 'is-warn' : ''}`} /> 월말 예상 {won(projectedCost)}
          </li>
          <li>월 예산 {won(monthlyBudget)}</li>
        </ul>
        <p className="admin-panel__note">
          월말 예상 비용이 예산의 {Math.round(warnAt * 100)}%를 넘으면 <Link href="/admin">대시보드</Link>의 &ldquo;AI 월
          사용량 경고&rdquo;에 표시되고, 이 화면으로 연결됩니다.
        </p>
      </section>

      <section className="admin-panel">
        <h2>최근 14일 호출 수</h2>
        <BarList
          items={usage.daily.map((d) => ({ label: d.date, value: d.calls }))}
          format={(v) => `${num(v)}회`}
        />
        <p className="admin-panel__note">오늘(10-24)은 정오까지의 호출 수입니다.</p>
      </section>
    </>
  )
}
