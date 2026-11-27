import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { isMissingTable, koreaDay } from '@/lib/visits.js'

// 관리자 → 유입·전환 분석. 방문 기록(site_visits, 0032)만으로 계산합니다. 새 표를 만들지 않습니다.
//   한 사람 = 그날의 방문자(visitor는 날짜별 해시라 하루 안에서만 같은 사람)
//   유입 경로 = 그 사람이 그날 처음 본 화면의 referrer_host (링크에 utm_source가 있으면 'utm:이름'으로 저장, src/lib/visits.js)
//   단계 = 그날 본 화면: 상품 상세 → 장바구니 → 주문서 → 결제 완료 화면
// 주문과 방문을 잇는 값은 없어서, '결제 완료 화면까지 간 사람'을 주문으로 셉니다.

const STEPS = [
  { key: 'visit', label: '방문', test: () => true },
  { key: 'product', label: '상품 보기', test: (p) => /^\/products\/[^/]+$/.test(p) },
  { key: 'cart', label: '장바구니', test: (p) => p === '/cart' },
  { key: 'order', label: '주문서', test: (p) => p === '/order' },
  { key: 'paid', label: '결제 완료', test: (p) => p === '/order/success' || p === '/order/complete' },
]

// 들어온 곳 이름. utm_source가 붙은 링크면 그 이름을 먼저 씁니다.
const UTM = { instagram: '인스타그램', insta: '인스타그램', kakao: '카카오톡 공유', kakaotalk: '카카오톡 공유', naver: '네이버 검색', blog: '네이버 블로그', google: '구글 검색' }
export function sourceOf(host) {
  if (!host) return '바로 들어옴'
  if (host.startsWith('utm:')) {
    const name = host.slice(4).toLowerCase()
    return UTM[name] ?? `링크: ${name}`
  }
  if (/blog\.naver|m\.blog\.naver/.test(host)) return '네이버 블로그'
  if (/naver\.com$/.test(host)) return '네이버 검색'
  if (/(^|\.)google\./.test(host)) return '구글 검색'
  if (/(^|\.)daum\.net$/.test(host)) return '다음 검색'
  if (/instagram\.com$/.test(host)) return '인스타그램'
  if (/kakao|kakaocdn/.test(host)) return '카카오톡 공유'
  if (/facebook\.com$|fb\.com$/.test(host)) return '페이스북'
  return '기타'
}

/**
 * 방문 기록 줄([{ day, visitor, path, referrer_host, visited_at }])을 화면에 쓸 숫자로 묶습니다. (DB 없이 계산만 — 시연에도 씀)
 */
export function summarizeTraffic(rows) {
  const people = new Map() // 'day|visitor' → { source, steps: Set }
  for (const r of [...rows].sort((a, b) => String(a.visited_at).localeCompare(String(b.visited_at)))) {
    const key = `${r.day}|${r.visitor}`
    if (!people.has(key)) people.set(key, { source: sourceOf(r.referrer_host), steps: new Set() })
    const person = people.get(key)
    for (const s of STEPS) if (s.test(r.path)) person.steps.add(s.key)
  }
  const list = [...people.values()]
  const visitors = list.length

  const funnel = STEPS.map((s) => ({ key: s.key, label: s.label, count: list.filter((p) => p.steps.has(s.key)).length }))
  // 앞 단계에서 다음 단계로 넘어간 비율. 가장 많이 빠지는 구간을 찾습니다.
  const rates = funnel.slice(1).map((s, i) => ({ from: funnel[i].label, to: s.label, rate: funnel[i].count ? s.count / funnel[i].count : null }))
  const worst = rates.filter((r) => r.rate != null).sort((a, b) => a.rate - b.rate)[0] ?? null

  const bySource = new Map()
  for (const p of list) {
    const s = bySource.get(p.source) ?? { label: p.source, visitors: 0, orders: 0 }
    s.visitors += 1
    if (p.steps.has('paid')) s.orders += 1
    bySource.set(p.source, s)
  }
  const sources = [...bySource.values()]
    .map((s) => ({ ...s, share: visitors ? s.visitors / visitors : 0, rate: s.visitors ? s.orders / s.visitors : 0 }))
    .sort((a, b) => b.visitors - a.visitors)
  const orders = funnel.at(-1).count
  // '가장 잘 사는 경로'는 방문자가 너무 적은 경로(5명 미만)를 빼고 고릅니다. 1명 중 1명 = 100% 같은 착시를 막기 위해서입니다.
  const best = [...sources].filter((s) => s.visitors >= 5 && s.orders > 0).sort((a, b) => b.rate - a.rate)[0] ?? null

  return { visitors, orders, rate: visitors ? orders / visitors : 0, funnel, rates, worst, sources, best }
}

/** 최근 days일(오늘 포함, 한국 날짜)의 유입·전환. 방문 기록 표가 아직 없으면 { missing: true } */
export async function getTrafficReport(days = 7) {
  const span = days === 30 ? 30 : 7
  const since = koreaDay(new Date(Date.now() - (span - 1) * 86_400_000))
  const rows = []
  // 한 번에 1,000줄씩 끝까지 읽습니다. (최대 50,000줄 — 넘으면 앞부분만으로 계산)
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await db()
      .from('site_visits')
      .select('day, visitor, path, referrer_host, visited_at')
      .gte('day', since)
      .order('id')
      .range(from, from + 999)
    if (error) {
      if (isMissingTable(error)) return { missing: true, days: span }
      must({ error })
    }
    rows.push(...data)
    if (data.length < 1000) break
  }
  return { ...summarizeTraffic(rows), days: span, since }
}
