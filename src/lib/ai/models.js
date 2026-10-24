// 쓸 수 있는 모델 목록입니다. 서버·클라이언트 양쪽에서 import 할 수 있습니다.
// (모델 이름일 뿐 비밀값이 아니라서 브라우저에 노출돼도 괜찮습니다)
//
// 호출하는 쪽은 긴 모델 ID 대신 별칭을 씁니다:
//   askAI('안녕', { model: 'smart' })
//
// 별칭을 쓰는 이유: 모델은 자주 바뀌고 이름이 깁니다. 여러 파일에 ID를 흩어
// 놓으면 교체할 때 전부 찾아 고쳐야 하므로, 바뀌는 건 이 파일 하나로 모읍니다.
// 2026-10-24 기준 OpenRouter 목록에서 확인한 ID와 가격입니다.

export const MODELS = {
  fast: {
    id: 'anthropic/claude-haiku-5.5',
    fallbacks: ['google/gemini-3.1-flash-lite', 'openai/gpt-5.4-nano'],
    label: '빠름',
    note: '챗봇 상담처럼 짧게 자주 주고받는 용도. 싸고 한국어도 자연스럽습니다.',
    price: '$0.10 / $0.50 per M',
  },
  balanced: {
    id: 'google/gemini-3-flash-preview',
    fallbacks: ['openai/gpt-5-mini', 'anthropic/claude-haiku-5.5'],
    label: '보통',
    note: '상품 설명 생성처럼 품질이 좀 더 필요한 작업.',
    price: '$0.50 / $3.00 per M',
  },
  smart: {
    id: 'anthropic/claude-opus-4.6',
    fallbacks: ['openai/gpt-5.5', 'google/gemini-3.1-pro-preview'],
    label: '똑똑함',
    note: '복잡한 추론이 필요할 때만. 비싸니 반복 호출하지 마세요.',
    price: '$5.00 / $25.00 per M',
  },
  cheap: {
    id: 'qwen/qwen3-235b-a22b-2507',
    fallbacks: ['meta-llama/llama-3.3-70b-instruct', 'deepseek/deepseek-v3.2'],
    label: '초저가',
    note: '분류·요약처럼 대량으로 돌리는 단순 작업.',
    price: '$0.09 / $0.55 per M',
  },
  free: {
    id: 'google/gemma-4-31b-it:free',
    fallbacks: ['nvidia/nemotron-3.5-lightning:free', 'thinkingmachines/inkling:free'],
    label: '무료',
    note: '개발 중 테스트용. 분당 요청 제한이 빡빡해 실제 서비스에는 쓰지 마세요.',
    price: '무료',
  },
  vision: {
    id: 'google/gemini-3.1-flash-lite',
    fallbacks: ['anthropic/claude-haiku-5.5'],
    label: '이미지',
    note: '사진을 함께 보내야 할 때 (상품 사진 판별 등).',
    price: '$0.25 / $1.50 per M',
  },
}

// 모델을 지정하지 않으면 쓰는 기본값입니다.
// .env.local의 OPENROUTER_MODEL로 별칭이나 모델 ID를 직접 지정해 덮을 수 있습니다.
export const DEFAULT_MODEL = 'fast'

export const MODEL_NAMES = Object.keys(MODELS)

/**
 * 별칭이나 모델 ID를 실제 호출에 쓸 형태로 바꿉니다.
 *
 * 목록에 없는 값은 OpenRouter 모델 ID로 보고 그대로 통과시킵니다.
 * 그래야 이 파일을 고치지 않고도 새 모델을 바로 시험해 볼 수 있습니다.
 *
 * @param {string} [name] 별칭('fast') 또는 모델 ID('anthropic/claude-haiku-5.5')
 * @returns {{model: string, models: string[]}} models는 대체 모델을 포함한 순서 목록
 */
export function resolveModel(name) {
  const key = name || DEFAULT_MODEL
  const preset = MODELS[key]
  if (!preset) return { model: key, models: [key] }
  return { model: preset.id, models: [preset.id, ...preset.fallbacks] }
}
