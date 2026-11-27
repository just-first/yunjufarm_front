import 'server-only'
import { db } from '@/lib/db/supabase.js'
import { isMissingTable, koreaDay } from '@/lib/visits.js'
import { isMissingColumn } from '@/lib/db/missingColumn.js'
import { fetchAllResult } from '@/lib/db/fetchAll.js'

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
 *   sources: { label: string, value: number }[], pages: { label: string, value: number }[],
 *   funnel: { label: string, value: number }[], bySource: { label: string, visitors: number, orders: number, rate: number }[] | null }>}
 */
export async function getTrafficSources(days = DAYS) {
  const from = addDays(koreaDay(new Date()), -(days - 1))
  // PostgREST는 한 번에 1000줄만 주므로 나눠 끝까지 읽습니다. (최대 5만 줄)
  const read = (cols) =>
    fetchAllResult(() => db().from('site_visits').select(cols).gte('day', from).order('visited_at', { ascending: true }).order('id'), { max: 50000 })
  let { data, error } = await read('day, visitor, path, referrer_host, utm_source, visited_at')
  // utm_source 칸(0034)이 아직 없으면 그 칸 없이 읽습니다.
  if (isMissingColumn(error)) ({ data, error } = await read('day, visitor, path, referrer_host, visited_at'))
  if (error) {
    if (!isMissingTable(error)) console.error('[admin] 유입 경로를 읽지 못했습니다', error.message)
    return null
  }

  // 사람(그날의 방문자)마다: 처음 들어온 곳, 본 화면 단계
  const people = new Map() // key → { source, product, cart, order }
  const pages = new Map()
  for (const r of data ?? []) {
    const key = `${r.day} ${r.visitor}`
    const p = people.get(key) ?? { source: null, product: false, cart: false, order: false }
    if (!p.source) p.source = r.utm_source ? `${r.utm_source} (링크)` : r.referrer_host ? sourceName(r.referrer_host) : null
    if (/^\/products\/[^/]+/.test(r.path)) p.product = true
    if (r.path === '/cart') p.cart = true
    if (r.path === '/order' || r.path.startsWith('/order/')) p.order = true
    people.set(key, p)
    pages.set(r.path, (pages.get(r.path) ?? 0) + 1)
  }
  for (const p of people.values()) p.source ??= '바로 들어옴'
  const bySource = new Map()
  for (const p of people.values()) bySource.set(p.source, (bySource.get(p.source) ?? 0) + 1)

  // 같은 기간 결제된 주문 묶음. visit_key(0034)가 있으면 경로별로도 셉니다.
  const fromIso = new Date(`${from}T00:00:00+09:00`).toISOString()
  const paid = await fetchAllResult(
    () => db().from('payments').select('group_id').in('status', ['paid', 'partial_cancelled']).gte('paid_at', fromIso).order('id'),
    { max: 5000 },
  )
  const groupIds = [...new Set((paid.data ?? []).map((p) => p.group_id))]
  const orders = groupIds.length

  let sourceOrders = null
  if (groupIds.length) {
    const keys = await db().from('order_groups').select('id, visit_key').in('id', groupIds.slice(0, 1000))
    if (!keys.error) {
      sourceOrders = new Map()
      for (const g of keys.data ?? []) {
        const src = g.visit_key && people.get(g.visit_key)?.source
        const label = src ?? '알 수 없음'
        sourceOrders.set(label, (sourceOrders.get(label) ?? 0) + 1)
      }
    } else if (!isMissingColumn(keys.error)) console.error('[admin] 주문 유입 경로를 읽지 못했습니다', keys.error.message)
  } else sourceOrders = new Map()

  const visitors = people.size
  const list = [...people.values()]
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, value]) => ({ label, value }))
  const rateOf = (o, v) => (v ? Math.round((o / v) * 1000) / 10 : 0)
  return {
    days,
    visitors,
    orders,
    rate: rateOf(orders, visitors),
    sources: top(bySource, 8),
    pages: top(pages, 8),
    funnel: [
      { label: '방문', value: visitors },
      { label: '상품 보기', value: list.filter((p) => p.product).length },
      { label: '장바구니', value: list.filter((p) => p.cart).length },
      { label: '주문서', value: list.filter((p) => p.order).length },
      { label: '결제', value: orders },
    ],
    bySource: sourceOrders
      ? top(bySource, 8).map(({ label, value }) => ({ label, visitors: value, orders: sourceOrders.get(label) ?? 0, rate: rateOf(sourceOrders.get(label) ?? 0, value) }))
      : null,
  }
}
