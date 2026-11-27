import 'server-only'

// 택배 배송 조회 API (tracker.delivery). 키가 없으면 아무것도 부르지 않고 예전처럼 '발송 = 배송 완료'로 동작합니다.
//
// 켜는 법: https://console.tracker.delivery 에서 앱을 만들고 Client ID·Secret을 .env.local / Railway Variables에 넣습니다.
//   TRACKER_DELIVERY_CLIENT_ID=...
//   TRACKER_DELIVERY_CLIENT_SECRET=...
// 켜지면
//   · 발송 처리 → '배송 중'으로 두고 (택배사가 아래 목록에 있을 때만)
//   · 예약 작업(/api/cron/orders)과 손님의 '배송 상황 보기'가 택배사 기록을 읽어 배달 완료면 '배송 완료'로 바꿉니다.
//   · 기록이 끝내 안 잡히면 TRACKER_FALLBACK_DAYS(기본 10일) 뒤 '배송 완료'로 정리합니다.
// 설명: docs/delivery-tracking.md

const API = 'https://apis.tracker.delivery/graphql'

/** 판매자 화면의 택배사 이름(src/lib/seller/orderSheet.js CARRIERS) → tracker.delivery 택배사 ID */
const CARRIER_IDS = {
  CJ대한통운: 'kr.cjlogistics',
  우체국택배: 'kr.epost',
  한진택배: 'kr.hanjin',
  롯데택배: 'kr.lotte',
  로젠택배: 'kr.logen',
  경동택배: 'kr.kdexp',
}

export const trackingEnabled = () => Boolean(process.env.TRACKER_DELIVERY_CLIENT_ID && process.env.TRACKER_DELIVERY_CLIENT_SECRET)

// 시연·시험용 가짜 택배사 (tracker.delivery 'dev.track.dummy'). TRACKER_TEST_CARRIER=true 일 때만 켜집니다.
// 송장번호에 배달 완료 시각을 넣습니다. 예) 2026-11-27T09:00:00Z → 그 전 하루 동안 3시간마다 '배송 중', 그 시각에 '배달 완료'.
export const TEST_CARRIER = '테스트택배'
const DUMMY_ID = 'dev.track.dummy'
const testCarrierOn = () => process.env.TRACKER_TEST_CARRIER === 'true'

/** 조회할 수 있는 택배사인지 (이름 → ID, 없으면 null) */
export const carrierId = (carrier) => {
  const name = String(carrier ?? '').replace(/\s+/g, '')
  if (name === TEST_CARRIER) return testCarrierOn() ? DUMMY_ID : null
  return CARRIER_IDS[name] ?? null
}

/** 발송 처리 때 '배송 중'으로 둘지 (키가 있고 조회 가능한 택배사) */
export const canTrack = (carrier) => trackingEnabled() && Boolean(carrierId(carrier))

/** 기록이 안 잡혀도 이 날짜가 지나면 배송 완료로 정리 */
export const fallbackDays = () => {
  const n = Number(process.env.TRACKER_FALLBACK_DAYS)
  return Number.isFinite(n) && n > 0 ? n : 10
}

const QUERY = `query Track($carrierId: ID!, $trackingNumber: String!) {
  track(carrierId: $carrierId, trackingNumber: $trackingNumber) {
    lastEvent { time status { code name } description }
    events(last: 30) { edges { node { time status { code name } description location { name } } } }
  }
}`

// 택배사 상태 코드 → 손님 화면에 보일 말 (API의 status.name은 영어라 코드로 바꿉니다)
const STATUS_KO = {
  INFORMATION_RECEIVED: '접수',
  AT_PICKUP: '집화',
  IN_TRANSIT: '이동 중',
  OUT_FOR_DELIVERY: '배달 출발',
  ATTEMPT_FAIL: '배달 못 함',
  DELIVERED: '배달 완료',
  AVAILABLE_FOR_PICKUP: '찾아가실 곳 도착',
  EXCEPTION: '확인 필요',
}
const statusKo = (status) => STATUS_KO[status?.code] ?? status?.name ?? ''

// 같은 송장을 짧은 시간에 여러 번 부르지 않게 (서버 한 대 기준, 5분)
const cache = new Map()
const TTL = 5 * 60_000

/**
 * 송장 하나의 배송 기록.
 * @returns {Promise<
 *   | { skipped: true }
 *   | { error: string }
 *   | { delivered: boolean, deliveredAt: string | null, status: string, events: { time: string, status: string, code: string, description: string, location: string }[] }
 * >}
 */
export async function fetchTracking(carrier, trackingNo) {
  const id = carrierId(carrier)
  // 시험용 택배사는 송장번호가 시각(2026-11-27T09:00:00Z)이라 기호를 지우지 않습니다.
  const no = id === DUMMY_ID ? String(trackingNo ?? '').trim() : String(trackingNo ?? '').replace(/[^0-9A-Za-z]/g, '')
  if (!trackingEnabled() || !id || !no) return { skipped: true }

  const key = `${id}:${no}`
  const hit = cache.get(key)
  if (hit && hit.at > Date.now() - TTL) return hit.value

  let value
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: {
        authorization: `TRACKQL-API-KEY ${process.env.TRACKER_DELIVERY_CLIENT_ID}:${process.env.TRACKER_DELIVERY_CLIENT_SECRET}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ query: QUERY, variables: { carrierId: id, trackingNumber: no } }),
      signal: AbortSignal.timeout(10_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json) return { error: `조회 실패 (${res.status})` }
    if (json.errors?.length) {
      // 아직 택배사에 접수되지 않은 송장은 NOT_FOUND로 옵니다 → 기록 없음으로 봅니다.
      const notFound = json.errors.some((e) => e.extensions?.code === 'NOT_FOUND')
      if (!notFound) return { error: json.errors[0]?.message ?? '조회 실패' }
      value = { delivered: false, deliveredAt: null, status: '택배사 접수 전', events: [] }
    } else {
      const track = json.data?.track
      const events = (track?.events?.edges ?? [])
        .map(({ node }) => ({
          time: node.time,
          code: node.status?.code ?? 'UNKNOWN',
          status: statusKo(node.status),
          description: node.description ?? '',
          location: node.location?.name ?? '',
        }))
        .sort((a, b) => (a.time < b.time ? 1 : -1)) // 최근 것이 위
      const last = track?.lastEvent
      const delivered = last?.status?.code === 'DELIVERED'
      value = {
        delivered,
        deliveredAt: delivered ? last.time : null,
        status: statusKo(last?.status) || (events.length ? events[0].status : '택배사 접수 전'),
        events,
      }
    }
  } catch (error) {
    return { error: error.name === 'TimeoutError' ? '택배사 응답이 늦어요.' : '조회 실패' }
  }
  cache.set(key, { at: Date.now(), value })
  if (cache.size > 500) cache.delete(cache.keys().next().value)
  return value
}
