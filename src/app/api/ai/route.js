import { MODEL_NAMES } from '@/lib/ai/models.js'
import { chat, chatStream } from '@/lib/ai/openrouter.js'

// 브라우저에서 OpenRouter를 직접 부르면 API 키가 노출되므로,
// 클라이언트는 반드시 이 라우트를 거칩니다. 키는 서버에만 남습니다.

// 누구나 부를 수 있는 공개 엔드포인트라 입력 크기를 제한합니다.
// 긴 글을 통째로 밀어 넣어 토큰을 소모시키는 걸 막기 위함입니다.
const MAX_MESSAGES = 30
const MAX_CHARS = 8000

function validate(body) {
  const { input, model } = body

  // 모델 ID를 그대로 받으면 누가 비싼 모델을 지정해 크레딧을 태울 수 있습니다.
  // 그래서 브라우저에서는 models.js에 등록된 별칭만 쓸 수 있게 막습니다.
  // (서버 코드에서 chat()을 직접 부를 때는 어떤 모델 ID든 쓸 수 있습니다)
  if (model !== undefined && !MODEL_NAMES.includes(model)) {
    return `모델은 다음 중 하나여야 합니다: ${MODEL_NAMES.join(', ')}`
  }

  if (typeof input === 'string') {
    if (!input.trim()) return '질문이 비어 있습니다.'
    if (input.length > MAX_CHARS) return `질문이 너무 깁니다. (최대 ${MAX_CHARS}자)`
    return null
  }
  if (!Array.isArray(input) || input.length === 0) return 'input은 문자열이나 메시지 배열이어야 합니다.'
  if (input.length > MAX_MESSAGES) return `대화가 너무 깁니다. (최대 ${MAX_MESSAGES}개)`
  const total = input.reduce((sum, m) => sum + (m?.content?.length ?? 0), 0)
  if (total > MAX_CHARS) return `대화가 너무 깁니다. (최대 ${MAX_CHARS}자)`
  if (input.some((m) => !m || typeof m.content !== 'string' || !m.role)) {
    return '메시지는 role과 content를 가져야 합니다.'
  }
  return null
}

export async function POST(request) {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const invalid = validate(body)
  if (invalid) return Response.json({ error: invalid }, { status: 400 })

  const { input, system, model, temperature, maxTokens, stream } = body
  const options = { system, model, temperature, maxTokens }

  try {
    if (!stream) {
      const text = await chat(input, options)
      return Response.json({ text })
    }

    // 스트리밍은 SSE 대신 평문 조각을 그대로 흘려보냅니다.
    // 클라이언트가 받은 조각을 이어 붙이기만 하면 되어 더 단순합니다.
    const encoder = new TextEncoder()
    const body = new ReadableStream({
      async start(controller) {
        try {
          for await (const piece of chatStream(input, options)) {
            controller.enqueue(encoder.encode(piece))
          }
        } catch (error) {
          console.error('[api/ai] 스트리밍 중 오류', error)
        } finally {
          controller.close()
        }
      },
    })

    return new Response(body, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        // 프록시가 응답을 모아뒀다가 한 번에 보내면 스트리밍 효과가 사라집니다.
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error) {
    console.error('[api/ai] 호출 실패', error)
    // 내부 오류 메시지에 키나 모델 정보가 섞일 수 있어 그대로 돌려주지 않습니다.
    return Response.json({ error: 'AI 응답을 가져오지 못했습니다.' }, { status: 502 })
  }
}
