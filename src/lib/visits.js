import 'server-only'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db/supabase.js'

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

/** 링크에 붙은 utm_source(예: ?utm_source=instagram)를 유입 경로로 씁니다. 영문·숫자·_-만, 40자까지 */
function utmSource(raw) {
  return typeof raw === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(raw) ? `utm:${raw.toLowerCase()}` : null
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

  const salt = process.env.VISIT_SALT || process.env.SUPABASE_SECRET_KEY
  if (!salt) return
  // Railway 프록시가 붙여 주는 x-forwarded-for의 첫 번째가 손님 IP입니다.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || request.headers.get('x-real-ip') || ''
  const day = koreaDay()
  const visitor = createHash('sha256').update(`${ip}|${ua}|${day}|${salt}`).digest('base64url').slice(0, 22)
  const ownHost = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase()

  const { error } = await db()
    .from('site_visits')
    .insert({ day, visitor, path, referrer_host: utmSource(body?.utm) ?? referrerHost(body?.ref, ownHost), is_mobile: MOBILE.test(ua) })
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
