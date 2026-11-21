'use client'

// 대시보드 '방문자': 오늘 시간대별 방문자(어제 같은 시간 옅게 비교) + 최근 7일 추세.
// 데이터는 src/lib/admin/visits.js getVisitStats()가 내려 줍니다. 막대 모양은 매출 그래프(sa-chart)와 같은 클래스를 씁니다.
import { useState } from 'react'
import { num } from './_ui/format.js'
import { StatRow } from './_ui/ui.jsx'

// 축 눈금: 깔끔한 단위(1·2·5 × 10의 거듭제곱)로 4칸 안팎 (SalesAnalytics와 같은 규칙)
function niceTicks(max) {
  if (max <= 0) return [0, 1]
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].map((f) => f * mag).find((s) => s >= raw))
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
const dayLabel = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
const weekday = (day) => WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()]

/**
 * 세로 막대 그래프. cols: [{ key, label, tip: [제목, 줄...], bars: [{ value, className }] }]
 * 한 칸에 막대가 둘이면(어제·오늘) 2px 틈을 두고 나란히 그립니다.
 */
function Bars({ cols, labelEvery = 1 }) {
  const [hover, setHover] = useState(null)
  const ticks = niceTicks(Math.max(...cols.flatMap((c) => c.bars.map((b) => b.value)), 0))
  const top = ticks.at(-1)
  return (
    <div className="sa-chart" onMouseLeave={() => setHover(null)}>
      <div className="sa-chart__plot">
        {ticks.map((t) => (
          <div key={t} className="sa-chart__grid" style={{ bottom: `${(t / top) * 100}%` }}>
            <span>{num(t)}</span>
          </div>
        ))}
        <div className="sa-chart__cols">
          {cols.map((c, i) => (
            <button
              key={c.key}
              type="button"
              className={`sa-col ${hover === i ? 'is-hover' : ''}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={c.tip.join(', ')}
            >
              <span className="vs-pair">
                {c.bars.map((b) => (
                  <span key={b.className} className={`vs-bar ${b.className}`} style={{ height: `${(b.value / top) * 100}%` }} />
                ))}
              </span>
              {hover === i && (
                <span className={`sa-tip vs-tip ${i > cols.length / 2 ? 'sa-tip--left' : ''}`} role="tooltip">
                  <b>{c.tip[0]}</b>
                  {c.tip.slice(1).map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="sa-chart__x" aria-hidden="true">
        {cols.map((c, i) => (
          <span key={c.key} className={c.dim ? 'vs-dim' : ''}>
            {i % labelEvery === 0 ? c.label : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function VisitStats({ data }) {
  if (data.missing) {
    return (
      <p className="admin-mock admin-mock--inline" role="status">
        <strong>방문 기록 테이블이 아직 없어요</strong> (마이그레이션 0032 적용 필요) — supabase/migrations/0032_site_visits.sql을 SQL
        Editor에서 실행하면 그때부터 방문자가 쌓입니다.
      </p>
    )
  }
  if (data.failed) {
    return (
      <p className="admin-mock admin-mock--inline" role="alert">
        <strong>방문 통계를 읽지 못했습니다.</strong> 잠시 후 새로고침해 주세요.
      </p>
    )
  }

  const { hours, days, nowHour } = data
  const today = days.at(-1)
  const yesterday = days.at(-2)
  const yViewsSoFar = hours.slice(0, nowHour + 1).reduce((s, h) => s + h.yViews, 0)
  const weekVisitors = days.reduce((s, d) => s + d.visitors, 0)

  const hourCols = hours.map((h) => ({
    key: h.hour,
    label: `${h.hour}`,
    dim: h.hour > nowHour,
    tip: [
      `${h.hour}시~${h.hour + 1}시`,
      h.hour > nowHour ? '오늘: 아직 안 지났어요' : `오늘: ${num(h.visitors)}명 · 조회 ${num(h.views)}회`,
      `어제: ${num(h.yVisitors)}명 · 조회 ${num(h.yViews)}회`,
    ],
    bars: [
      { className: 'vs-bar--prev', value: h.yVisitors },
      { className: 'vs-bar--now', value: h.hour > nowHour ? 0 : h.visitors },
    ],
  }))
  const dayCols = days.map((d, i) => ({
    key: d.day,
    label: i === days.length - 1 ? '오늘' : `${dayLabel(d.day)}`,
    tip: [`${dayLabel(d.day)} (${weekday(d.day)})`, `방문자 ${num(d.visitors)}명`, `조회 ${num(d.views)}회`],
    bars: [{ className: i === days.length - 1 ? 'vs-bar--now' : 'vs-bar--day', value: d.visitors }],
  }))

  return (
    <div className="vs">
      <StatRow
        stats={[
          { label: '오늘 방문자', value: `${num(today.visitors)}명`, hint: `어제 하루 ${num(yesterday.visitors)}명` },
          {
            label: '오늘 조회 수',
            value: `${num(today.views)}회`,
            hint: `어제 이 시간까지 ${num(yViewsSoFar)}회`,
          },
          { label: '최근 7일 방문자', value: `${num(weekVisitors)}명`, hint: `하루 평균 ${num(Math.round(weekVisitors / days.length))}명` },
        ]}
      />
      <div className="vs-grid">
        <div>
          <div className="vs-head">
            <h3 className="dash-subhead">
              오늘 시간대별 방문자 <small>(한국 시간)</small>
            </h3>
            <ul className="sa-legend" aria-label="범례">
              <li>
                <i className="vs-bar--now" aria-hidden="true" />
                오늘
              </li>
              <li>
                <i className="vs-bar--prev" aria-hidden="true" />
                어제 같은 시간
              </li>
            </ul>
          </div>
          <Bars cols={hourCols} labelEvery={3} />
        </div>
        <div>
          <div className="vs-head">
            <h3 className="dash-subhead">최근 7일 방문자</h3>
          </div>
          <Bars cols={dayCols} />
        </div>
      </div>
      <details className="sa-table">
        <summary>표로 보기</summary>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th className="admin-table__num">방문자</th>
                <th className="admin-table__num">조회 수</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <td>
                    {dayLabel(d.day)} ({weekday(d.day)})
                  </td>
                  <td className="admin-table__num">{num(d.visitors)}명</td>
                  <td className="admin-table__num">{num(d.views)}회</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
