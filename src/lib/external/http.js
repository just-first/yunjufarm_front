import 'server-only'

// 외부 공공 API(국세청·공정위·KAMIS)를 부르는 공통 함수입니다.
//
// 이 폴더와 src/lib/biz, src/lib/prices의 외부 호출 모듈은 '@/' 대신 상대 경로로만 import 합니다.
// 그래야 scripts/api-check.mjs가 개발 서버 없이 같은 코드를 그대로 불러 키를 시험할 수 있습니다.

// KAMIS는 User-Agent가 브라우저가 아니면 응답하지 않고 연결을 끊습니다(curl·Node 기본값 모두 막힘).
// 다른 API에는 영향이 없어 모든 호출에 같은 값을 넣습니다.
export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

export class ExternalApiError extends Error {
  /**
   * @param {string} service 사람이 읽을 서비스 이름 (예: '국세청')
   * @param {string} message
   * @param {{status?: number, code?: string}} [info]
   */
  constructor(service, message, { status, code } = {}) {
    super(`[${service}] ${message}`)
    this.name = 'ExternalApiError'
    this.service = service
    this.status = status
    this.code = code
  }
}

// 키 문제·호출량 초과처럼 사용자가 다시 눌러도 안 되는 오류인지. 화면에 "잠시 후 다시"를 띄울지 고를 때 씁니다.
export const isConfigError = (error) => error instanceof ExternalApiError && [401, 403].includes(error.status)

// 공공데이터포털 게이트웨이는 resultType=json을 줘도 인증 오류는 XML 모양을 JSON/XML로 돌려줍니다.
function gatewayError(text) {
  const tag = (name) => text.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]
  return tag('returnAuthMsg') || tag('errMsg') || tag('resultMsg')
}

// 기관마다 다른 오류 본문에서 사람이 읽을 메시지와 코드를 꺼냅니다.
//   국세청 {code, msg} · 공공데이터포털 {OpenAPI_ServiceResponse: {cmmMsgHeader}}
function readableError(data) {
  const gw = data?.OpenAPI_ServiceResponse?.cmmMsgHeader
  if (gw) return { message: gw.returnAuthMsg || gw.errMsg, code: gw.returnReasonCode }
  if (data?.msg) return { message: data.msg, code: data.code }
  return { message: JSON.stringify(data).slice(0, 200) }
}

/**
 * JSON을 받아 옵니다. 시간 초과·네트워크 오류·5xx는 한 번 더 시도합니다.
 *
 * @param {string} service 오류 메시지에 붙일 서비스 이름
 * @param {string | URL} url
 * @param {object} [options]
 * @param {'GET'|'POST'} [options.method]
 * @param {Record<string, string>} [options.headers]
 * @param {unknown} [options.body] JSON으로 보낼 본문
 * @param {number} [options.timeoutMs]
 * @param {number} [options.retries]
 */
export async function fetchJson(service, url, { method = 'GET', headers = {}, body, timeoutMs = 8000, retries = 1 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    let res
    try {
      res = await fetch(url, {
        method,
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...headers,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      })
    } catch (error) {
      if (attempt < retries) continue
      const message = error.name === 'TimeoutError' ? `${timeoutMs / 1000}초 안에 응답이 없습니다` : `연결 실패: ${error.message}`
      throw new ExternalApiError(service, message)
    }

    if (res.status >= 500 && attempt < retries) continue

    const text = await res.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      const reason = gatewayError(text) ?? text.slice(0, 200)
      throw new ExternalApiError(service, `JSON이 아닌 응답 (${res.status}): ${reason}`, { status: res.status })
    }
    if (!res.ok) {
      const { message, code } = readableError(data)
      throw new ExternalApiError(service, `${res.status} ${message}`, {
        status: res.status,
        code: code === undefined ? undefined : String(code),
      })
    }
    return data
  }
}

/** 문자열 값만 꺼냅니다. KAMIS JSON은 빈 값을 '' 대신 []로 줍니다. */
export const str = (value) => (typeof value === 'string' ? value.trim() : '')

/** '12,500' → 12500. 비었거나 '-'면 null */
export function toNumber(value) {
  const s = str(value).replace(/,/g, '')
  if (!s || s === '-') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
