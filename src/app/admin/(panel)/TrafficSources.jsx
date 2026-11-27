'use client'

import { num } from './_ui/format.js'
import { BarList, StatRow } from './_ui/ui.jsx'

// 대시보드 '유입 경로': 어디서 들어왔는지(사람 기준), 많이 본 화면(조회 기준), 방문 대비 주문 비율.
export default function TrafficSources({ data }) {
  if (!data) return null
  if (!data.visitors) return <p className="admin-panel__note">최근 {data.days}일 방문 기록 없음</p>
  const pct = (v) => `${num(v)}명 · ${Math.round((v / data.visitors) * 100)}%`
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
          <h3>많이 본 화면</h3>
          <BarList items={data.pages} format={(v) => `${num(v)}회`} />
        </div>
      </div>
    </>
  )
}
