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

// ---------------------------------------------------------------------------
// 유입 경로: 사람(그날의 visitor)마다 처음 들어온 사이트(referrer_host)로 나눕니다. 없으면 '바로 들어옴'.
// 전환: 같은 기간 결제된 주문 묶음 수 ÷ 방문자 수 (사람과 주문을 잇는 칸이 없어 전체 비율만 셉니다).
// ---------------------------------------------------------------------------

const SOURCES = [
  [/(^|\.)naver\.com$/, '네이버'],
  [/(^|\.)(google\.[a-z.]+|googleusercontent\.com)$/, '구글'],
  [/(^|\.)(daum\.net|kakao\.com|kakaocdn\.net)$/, '다음·카카오'],
  [/(^|\.)instagram\.com$/, '인스타그램'],
  [/(^|\.)(facebook\.com|fb\.com)$/, '페이스북'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, '유튜브'],
  [/(^|\.)(bing\.com)$/, '빙'],
]
const sourceName = (host) => (host ? (SOURCES.find(([re]) => re.test(host))?.[1] ?? host) : '바로 들어옴')

/**
 * @returns {Promise<null | { days: number, visitors: number, orders: number, rate: number,
 *   sources: { label: string, value: number }[], pages: { label: string, value: number }[] }>}
 */
export async function getTrafficSources(days = DAYS) {
  const from = addDays(koreaDay(new Date()), -(days - 1))
  const { data, error } = await db()
    .from('site_visits')
    .select('day, visitor, path, referrer_host, visited_at')
    .gte('day', from)
    .order('visited_at', { ascending: true })
    .limit(50000)
  if (error) {
    if (!isMissingTable(error)) console.error('[admin] 유입 경로를 읽지 못했습니다', error.message)
    return null
  }
  const people = new Map() // `${day} ${visitor}` → 처음 경로
  const pages = new Map()
  for (const r of data ?? []) {
    const key = `${r.day} ${r.visitor}`
    if (!people.has(key)) people.set(key, sourceName(r.referrer_host))
    else if (r.referrer_host && people.get(key) === '바로 들어옴') people.set(key, sourceName(r.referrer_host))
    pages.set(r.path, (pages.get(r.path) ?? 0) + 1)
  }
  const bySource = new Map()
  for (const s of people.values()) bySource.set(s, (bySource.get(s) ?? 0) + 1)

  const fromIso = new Date(`${from}T00:00:00+09:00`).toISOString()
  const { count } = await db()
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .in('status', ['paid', 'partial_cancelled'])
    .gte('paid_at', fromIso)
  const visitors = people.size
  const orders = count ?? 0
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, value]) => ({ label, value }))
  return {
    days,
    visitors,
    orders,
    rate: visitors ? Math.round((orders / visitors) * 1000) / 10 : 0,
    sources: top(bySource, 8),
    pages: top(pages, 8),
  }
}
