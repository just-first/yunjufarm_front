import 'server-only'
import { resolveModel } from './models.js'

// OpenRouter 호출을 한곳에 모은 서버 전용 모듈입니다.
// API 키는 절대 브라우저로 내려가면 안 되므로, 클라이언트 컴포넌트에서는
// 이 파일 대신 `@/lib/ai/client.js`를 통해 /api/ai 라우트를 호출하세요.
//
// 쓸 수 있는 모델과 별칭은 `./models.js`에 있습니다.

const API_URL = 'https://openrouter.ai/api/v1/chat/completions'

// OpenRouter 순위표에 사이트 이름을 남기는 선택 헤더입니다. 없어도 동작합니다.
// HTTP 헤더 값에는 한글을 넣을 수 없습니다. 넣으면 fetch가 요청을 보내기도 전에
// "Cannot convert argument to a ByteString" 오류로 실패해 모든 AI 호출이 막힙니다.
// 그래서 기본값은 영문이고, 환경변수에 한글이 들어오면 기본값으로 대신합니다.
const ascii = (value) => (value && /^[\x20-\x7e]+$/.test(value) ? value : '')
const SITE_URL = ascii(process.env.OPENROUTER_SITE_URL)
export const SITE_NAME = ascii(process.env.OPENROUTER_SITE_NAME) || 'Yunju Farm'

function apiKey() {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) {
    throw new Error(
      'OPENROUTER_API_KEY가 없습니다. .env.local에 키를 넣고 개발 서버를 다시 시작하세요.',
    )
  }
  return key
}

// 호출하는 쪽이 문자열 하나만 넘겨도, 메시지 배열을 넘겨도 되게 맞춰줍니다.
export function toMessages(input, system) {
  const list = typeof input === 'string' ? [{ role: 'user', content: input }] : [...input]
  if (system) list.unshift({ role: 'system', content: system })
  return list
}

// 응답이 끝없이 늦어지면 서버 함수가 붙잡혀 있으므로 기본 상한을 둡니다. 더 짧게 끊으려면 signal이나 timeoutMs를 넘기세요.
// 시간이 다 되면 name이 'TimeoutError'인 오류가 납니다.
const DEFAULT_TIMEOUT_MS = 120_000

async function request({ input, system, model, temperature, maxTokens, responseFormat, stream, signal, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  // models 배열을 함께 보내면 앞 모델이 과부하·오류일 때 OpenRouter가
  // 다음 모델로 알아서 넘깁니다. 무료 모델의 잦은 429를 이걸로 흡수합니다.
  const { model: primary, models } = resolveModel(model || process.env.OPENROUTER_MODEL)
  const timeout = AbortSignal.timeout(timeoutMs)

  const res = await fetch(API_URL, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      'Content-Type': 'application/json',
      ...(SITE_URL && { 'HTTP-Referer': SITE_URL }),
      'X-Title': SITE_NAME,
    },
    body: JSON.stringify({
      model: primary,
      ...(models.length > 1 && { models }),
      messages: toMessages(input, system),
      ...(temperature !== undefined && { temperature }),
      ...(maxTokens !== undefined && { max_tokens: maxTokens }),
      // 구조화 출력(JSON Schema)을 지원하는 제공자로만 보내야 형식이 지켜집니다.
      ...(responseFormat && { response_format: responseFormat, provider: { require_parameters: true } }),
      ...(stream && { stream: true }),
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 300)}`)
  }
  return res
}

/**
 * 답변을 통째로 받아옵니다. (기본 방식)
 *
 * @param {string | Array<{role: string, content: string}>} input 질문 문자열 또는 메시지 배열
 * @param {object} [options]
 * @param {string} [options.system] 시스템 프롬프트
 * @param {string} [options.model] 모델 별칭('fast','smart'…) 또는 OpenRouter 모델 ID
 * @param {number} [options.temperature]
 * @param {number} [options.maxTokens]
 * @param {object} [options.responseFormat] 구조화 출력. 예: { type: 'json_schema', json_schema: { name, strict: true, schema } }
 *   답은 여전히 문자열이라 JSON.parse는 호출하는 쪽에서 합니다.
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.timeoutMs] 이 시간(ms)이 지나면 끊습니다. 기본 120초
 * @param {(reason: string | null) => void} [options.onFinish] 답이 끝난 이유('stop' · 'length' 등). 'length'면 max_tokens에 걸려 잘린 것
 * @returns {Promise<string>} 답변 텍스트
 */
export async function chat(input, options = {}) {
  const res = await request({ input, ...options, stream: false })
  const data = await res.json()
  options.onFinish?.(data.choices?.[0]?.finish_reason ?? null)
  return data.choices?.[0]?.message?.content ?? ''
}

/**
 * 지금 쓰는 API 키의 실제 사용 금액(OpenRouter 크레딧, 달러). 관리자 → 사용량 화면에서 씁니다.
 * 월·주·일은 OpenRouter 기준(UTC)입니다.
 *
 * @returns {Promise<{totalUsd: number, monthlyUsd: number, weeklyUsd: number, dailyUsd: number, limitUsd: number | null, remainingUsd: number | null}>}
 */
export async function getKeyUsage({ signal } = {}) {
  const res = await fetch('https://openrouter.ai/api/v1/key', {
    signal,
    headers: { Authorization: `Bearer ${apiKey()}` },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const { data } = await res.json()
  const num = (v) => (typeof v === 'number' ? v : 0)
  return {
    totalUsd: num(data.usage),
    monthlyUsd: num(data.usage_monthly),
    weeklyUsd: num(data.usage_weekly),
    dailyUsd: num(data.usage_daily),
    limitUsd: typeof data.limit === 'number' ? data.limit : null,
    remainingUsd: typeof data.limit_remaining === 'number' ? data.limit_remaining : null,
  }
}

/**
 * 답변을 조각(토큰) 단위로 받아옵니다. for await로 돌리면 됩니다.
 *
 *   for await (const piece of chatStream('안녕')) process.stdout.write(piece)
 *
 * @param {string | Array<{role: string, content: string}>} input
 * @param {object} [options] chat()과 동일
 * @returns {AsyncGenerator<string>}
 */
export async function* chatStream(input, options = {}) {
  const res = await request({ input, ...options, stream: true })
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      // SSE는 줄 단위로 오는데 청크가 줄 중간에서 끊길 수 있어
      // 마지막 조각은 다음 청크와 이어 붙이려고 버퍼에 남겨 둡니다.
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        // OpenRouter는 연결 유지를 위해 ': OPENROUTER PROCESSING' 주석을 보냅니다.
        if (!trimmed.startsWith('data:')) continue
        const payload = trimmed.slice(5).trim()
        if (payload === '[DONE]') return
        let choice
        try {
          choice = JSON.parse(payload).choices?.[0]
        } catch {
          // 깨진 줄 하나 때문에 전체 스트림을 끊지는 않습니다.
          continue
        }
        if (choice?.delta?.content) yield choice.delta.content
        // 마지막 조각에 멈춘 이유가 옵니다. 'length'면 max_tokens에 걸려 답이 잘린 것입니다.
        if (choice?.finish_reason) options.onFinish?.(choice.finish_reason)
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
