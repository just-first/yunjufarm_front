// 클라이언트 컴포넌트('use client')에서 AI를 부를 때 쓰는 모듈입니다.
// 실제 OpenRouter 호출은 /api/ai 라우트(서버)가 대신하므로 여기엔 키가 없습니다.

// 모델 고르는 UI(드롭다운 등)를 만들 때 쓰라고 같이 내보냅니다.
export { MODELS, MODEL_NAMES, DEFAULT_MODEL } from './models.js'

const ENDPOINT = '/api/ai'

async function errorMessage(res) {
  try {
    const data = await res.json()
    return data.error || `요청 실패 (${res.status})`
  } catch {
    return `요청 실패 (${res.status})`
  }
}

/**
 * AI에게 질문하고 답변 텍스트를 받습니다.
 *
 * 기본은 답변을 한 번에 받습니다.
 *
 *   const text = await askAI('배 보관은 어떻게 해요?')
 *
 * onToken을 넘기면 한 글자씩(토큰 단위로) 흘러 들어옵니다.
 * 두 방식 모두 완성된 전체 답변을 반환하므로 호출하는 쪽 코드는 거의 같습니다.
 *
 *   const text = await askAI('배 보관은?', {
 *     onToken: (piece, sofar) => setDraft(sofar),
 *   })
 *
 * 모델은 별칭으로 고릅니다. 목록은 `./models.js` 참고.
 *
 *   const text = await askAI('이 문의 분류해줘', { model: 'cheap' })
 *
 * @param {string | Array<{role: string, content: string}>} input 질문 문자열 또는 메시지 배열
 * @param {object} [options]
 * @param {(piece: string, sofar: string) => void} [options.onToken] 넘기면 스트리밍으로 동작
 * @param {string} [options.system] 시스템 프롬프트
 * @param {string} [options.model] 모델 별칭('fast','smart'…) 또는 OpenRouter 모델 ID
 * @param {number} [options.temperature]
 * @param {number} [options.maxTokens]
 * @param {AbortSignal} [options.signal] 취소용 (컴포넌트 언마운트 등)
 * @returns {Promise<string>} 전체 답변 텍스트
 */
export async function askAI(input, options = {}) {
  const { onToken, signal, ...rest } = options
  const stream = typeof onToken === 'function'

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input, ...rest, stream }),
  })

  if (!res.ok) throw new Error(await errorMessage(res))

  if (!stream) {
    const data = await res.json()
    return data.text ?? ''
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let sofar = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      // stream: true로 디코딩해야 여러 바이트로 쪼개진 한글이 깨지지 않습니다.
      const piece = decoder.decode(value, { stream: true })
      if (!piece) continue
      sofar += piece
      onToken(piece, sofar)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }

  return sofar
}
