import 'server-only'
import { db } from '@/lib/db/supabase.js'
import { isMissingTable, koreaDay } from '@/lib/visits.js'

// 대시보드 '방문자': 오늘 시간대별(어제 같은 시간 비교) + 최근 7일 추세. (0032_site_visits.sql의 site_visit_stats 집계)
// 방문자 = 그날 안에서 같은 IP·브라우저를 한 사람으로 센 수, 조회 = 화면을 연 횟수.

const DAYS = 7
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

/**
 * @returns {Promise<{missing: true} | {failed: true} | {
 *   today: string, nowHour: number,
 *   hours: {hour: number, views: number, visitors: number, yViews: number, yVisitors: number}[],
 *   days: {day: string, views: number, visitors: number}[],
 * }>}
 */
export async function getVisitStats() {
  const { data, error } = await db().rpc('site_visit_stats', { p_days: DAYS })
  if (error) {
    if (isMissingTable(error)) return { missing: true }
    console.error('[admin] 방문 통계를 읽지 못했습니다', error.message)
    return { failed: true }
  }
  return shapeVisitStats(data ?? [])
}

/** site_visit_stats 결과 줄(day, hour, views, visitors)을 화면용으로 묶습니다. */
export function shapeVisitStats(rows, now = new Date()) {
  const today = koreaDay(now)
  const yesterday = addDays(today, -1)
  const nowHour = Number(now.toLocaleString('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hourCycle: 'h23' }))

  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, views: 0, visitors: 0, yViews: 0, yVisitors: 0 }))
  const days = Array.from({ length: DAYS }, (_, i) => ({ day: addDays(today, i - DAYS + 1), views: 0, visitors: 0 }))
  const dayOf = Object.fromEntries(days.map((d) => [d.day, d]))

  for (const r of rows) {
    const views = Number(r.views)
    const visitors = Number(r.visitors)
    if (r.hour == null) {
      if (dayOf[r.day]) Object.assign(dayOf[r.day], { views, visitors })
    } else if (r.day === today) {
      Object.assign(hours[r.hour], { views, visitors })
    } else if (r.day === yesterday) {
      Object.assign(hours[r.hour], { yViews: views, yVisitors: visitors })
    }
  }
  return { today, nowHour, hours, days }
}
