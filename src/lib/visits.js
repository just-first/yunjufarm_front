import 'server-only'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db/supabase.js'
import { isMissingColumn } from '@/lib/db/missingColumn.js'

// 사이트 방문 기록 (0032_site_visits.sql). 쓰기는 /api/visit, 집계는 src/lib/admin/visits.js.
// IP·User-Agent는 해시에만 쓰고 저장하지 않습니다.

export const RETENTION_DAYS = 90
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|kakaotalk-scrap|yeti|daum|preview|headless|lighthouse|pingdom|python|curl|wget|axios|node-fetch|go-http|java\//i
const MOBILE = /mobi|android|iphone|ipad|ipod/i
// 관리자·생산자 센터·API는 손님 방문이 아니라 세지 않습니다.
const SKIP = /^\/(admin|seller|api|_next)(\/|$)/

/** 한국 날짜 'YYYY-MM-DD' */
export const koreaDay = (date = new Date()) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/** 0032를 아직 안 돌려 테이블·함수가 없을 때의 오류인지 */
export const isMissingTable = (error) =>
  ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(error?.code) || /does not exist|could not find/i.test(error?.message ?? '')

/** 경로 정리: 쿼리·해시를 떼고 200자로 자릅니다. 손님 화면 경로가 아니면 null */
function cleanPath(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null
  const path = raw.split(/[?#]/)[0].slice(0, 200)
  return SKIP.test(path) ? null : path
}

/** 다른 사이트에서 들어왔으면 그 호스트, 사이트 안 이동·없음이면 null */
function referrerHost(raw, ownHost) {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const host = new URL(raw).hostname.toLowerCase()
    return host && host !== ownHost ? host.slice(0, 100) : null
  } catch {
    return null
  }
}

/** utm_source 정리: 영문·숫자·_.- 만, 소문자 40자. 없거나 이상하면 null */
const cleanUtm = (raw) => {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 40) : ''
  return /^[a-z0-9_.-]+$/.test(v) ? v : null
}

/** 요청 → 그날의 방문자 키 (IP·브라우저·날짜 해시). 저장하지 않는 값으로만 만듭니다. */
function visitorOf(request, day) {
  const ua = request.headers.get('user-agent') ?? ''
  const salt = process.env.VISIT_SALT || process.env.SUPABASE_SECRET_KEY
  if (!ua || !salt) return null
  // Railway 프록시가 붙여 주는 x-forwarded-for의 첫 번째가 손님 IP입니다.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || request.headers.get('x-real-ip') || ''
  return createHash('sha256').update(`${ip}|${ua}|${day}|${salt}`).digest('base64url').slice(0, 22)
}

/** 주문에 남길 방문 키 'YYYY-MM-DD visitor'. 유입 경로별 주문 수를 셀 때 site_visits와 맞춰 봅니다. */
export function visitKeyOf(request) {
  const day = koreaDay()
  const visitor = visitorOf(request, day)
  return visitor ? `${day} ${visitor}` : null
}

/**
 * 손님 화면 조회 한 번을 기록합니다. 봇·관리자 화면·잘못된 값은 조용히 건너뜁니다. 실패해도 throw하지 않습니다.
 * @param {Request} request /api/visit 요청 (헤더에서 IP·브라우저를 읽습니다)
 * @param {{path?: unknown, ref?: unknown}} body
 */
export async function recordVisit(request, body) {
  const ua = request.headers.get('user-agent') ?? ''
  const path = cleanPath(body?.path)
  if (!path || !ua || BOT.test(ua)) return
  if (/prefetch|prerender/i.test(request.headers.get('sec-purpose') ?? request.headers.get('purpose') ?? '')) return

  const day = koreaDay()
  const visitor = visitorOf(request, day)
  if (!visitor) return
  const ownHost = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase()

  const row = { day, visitor, path, referrer_host: referrerHost(body?.ref, ownHost), is_mobile: MOBILE.test(ua) }
  const utm = cleanUtm(body?.utm)
  let { error } = await db()
    .from('site_visits')
    .insert(utm ? { ...row, utm_source: utm } : row)
  // utm_source 칸(0034)이 아직 없으면 그 칸만 빼고 다시 남깁니다.
  if (utm && isMissingColumn(error)) ({ error } = await db().from('site_visits').insert(row))
  // 테이블이 아직 없으면(0032 미적용) 조용히 넘어갑니다. 다른 오류만 로그에 남깁니다.
  if (error && !isMissingTable(error)) console.error('[visit] 방문 기록 실패', error.message)
}

/** 보관 기간(90일)이 지난 방문 기록을 지웁니다. 예약 작업 /api/cron/orders 가 부릅니다. */
export async function pruneOldVisits() {
  const before = koreaDay(new Date(Date.now() - RETENTION_DAYS * 864e5))
  const { count, error } = await db().from('site_visits').delete({ count: 'exact' }).lt('day', before)
  if (error) return isMissingTable(error) ? { skipped: '방문 기록 테이블이 없어요 (0032 미적용)' } : { error: error.message }
  return count ?? 0
}
