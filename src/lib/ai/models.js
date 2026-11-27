// 쓸 수 있는 모델 목록입니다. 서버·클라이언트 양쪽에서 import 할 수 있습니다.
// (모델 이름일 뿐 비밀값이 아니라서 브라우저에 노출돼도 괜찮습니다)
//
// 호출하는 쪽은 긴 모델 ID 대신 별칭을 씁니다:
//   askAI('안녕', { model: 'smart' })
//
// 별칭을 쓰는 이유: 모델은 자주 바뀌고 이름이 깁니다. 여러 파일에 ID를 흩어
// 놓으면 교체할 때 전부 찾아 고쳐야 하므로, 바뀌는 건 이 파일 하나로 모읍니다.
// 2026-11-03 기준 OpenRouter 목록에서 확인한 ID와 가격입니다. (입력 / 출력, 100만 토큰당 달러)
// 관리자 → 사용량 화면은 OpenRouter에서 실시간 가격을 받아 보여주고, 못 받으면 아래 price를 씁니다.

// ── 대화 모델 ──────────────────────────────────────────────

export const MODELS = {
  fast: {
    id: 'anthropic/claude-haiku-5.5',
    fallbacks: ['anthropic/claude-sonnet-5.5', 'google/gemini-3.1-flash-lite'],
    label: '빠름',
    note: '챗봇 상담처럼 짧게 자주 주고받는 용도. 사진도 함께 보낼 수 있습니다.',
    price: '$0.10 / $0.50 per M',
  },
  smart: {
    id: 'anthropic/claude-sonnet-5.5',
    fallbacks: ['anthropic/claude-haiku-5.5', 'google/gemini-3-flash-preview'],
    label: '똑똑함',
    note: 'RAG 답변 생성처럼 근거를 읽고 판단해야 하는 작업. 사진도 가능합니다.',
    price: '$2.00 / $10.00 per M',
  },
  free: {
    id: 'google/gemma-4-31b-it:free',
    fallbacks: ['nvidia/nemotron-3.5-lightning:free', 'thinkingmachines/inkling:free'],
    label: '무료',
    note: '개발 중 테스트용. 분당 요청 제한이 빡빡해 실제 서비스에는 쓰지 마세요.',
    price: '무료',
  },
}

// 모델을 지정하지 않으면 쓰는 기본값입니다.
// .env.local의 OPENROUTER_MODEL로 별칭이나 모델 ID를 직접 지정해 덮을 수 있습니다.
export const DEFAULT_MODEL = 'fast'

export const MODEL_NAMES = Object.keys(MODELS)

// 기능별로 쓰는 모델입니다. 기능의 모델을 바꾸려면 여기만 고치면 되고, 사용량 화면 요금표도 같이 바뀝니다.
export const FEATURE_MODELS = {
  chat: 'fast', // 상추봇 상담 (src/app/api/ai/route.js)
  copy: 'smart', // 상품 소개 문구 (src/lib/ai/productCopy.js)
  label: 'smart', // 표시사항 사진 읽기 (src/lib/ai/labelReader.js)
  brix: 'smart', // 당도 성적서(결과지) 사진 읽기 (src/lib/ai/brixReader.js) — 숫자 하나라도 틀리면 안 돼서 사진 잘 읽는 모델로
  recipe: 'smart', // 레시피 쓰기 (src/lib/ai/recipeWriter.js)
  voice: 'fast', // 상품 등록 '말로 한 번에 채우기' (src/lib/ai/voiceFill.js) — 말을 칸으로 나누기만 해서 싼 모델로
  season: 'fast', // 상품 저장 때 비어 있는 제철 채우기 (src/lib/ai/seasonGuess.js) — 한 줄 답이라 싼 모델로
  photoLayout: 'fast', // 사진 여러 장 정리·배치·설명 (src/lib/ai/photoLayout.js) — 썸네일 최대 12장을 한 번에, 싼 모델로
  claimCheck: 'fast', // 판매자 글의 효능·과장·인증 표현 찾기 (src/lib/ai/claimCheck.js) — 문장 몇 개라 싼 모델로
}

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

// ── 임베딩(벡터) 모델 ───────────────────────────────────────
//
// 문장을 숫자 배열로 바꿔 "뜻이 비슷한 문단 찾기"에 씁니다. RAG 상담의 검색
// 단계가 이걸 씁니다. 대화 모델과 달리 대체 모델을 두지 않습니다 —
// 모델이 다르면 벡터 공간이 달라서, 저장해 둔 벡터와 비교 자체가 안 됩니다.

export const EMBEDDING_MODELS = {
  gemini: {
    id: 'google/gemini-embedding-001',
    dimensions: 768,
    label: '제미나이 (기본)',
    note: '한국어를 포함한 다국어에 강합니다. 한 번에 2만 토큰까지.',
    price: '$0.15 per M',
  },
  'gemini-2': {
    id: 'google/gemini-embedding-2',
    dimensions: 768,
    label: '제미나이 2',
    note: '최신 버전. 입력 한도가 8192 토큰으로 더 짧습니다.',
    price: '$0.20 per M',
  },
  free: {
    id: 'nvidia/nemotron-3.5-embed-1b:free',
    dimensions: 0, // 모델 기본값을 그대로 씁니다 (dimensions 지정 미지원일 수 있음)
    label: '무료',
    note: '개발 중 테스트용.',
    price: '무료',
  },
}

export const DEFAULT_EMBEDDING_MODEL = 'gemini'

export const EMBEDDING_MODEL_NAMES = Object.keys(EMBEDDING_MODELS)

/**
 * 임베딩 모델 별칭을 실제 모델 ID와 차원 수로 바꿉니다.
 *
 * @param {string} [name] 별칭('gemini') 또는 모델 ID
 * @returns {{model: string, dimensions: number}} dimensions가 0이면 모델 기본값 사용
 */
export function resolveEmbeddingModel(name) {
  const key = name || DEFAULT_EMBEDDING_MODEL
  const preset = EMBEDDING_MODELS[key]
  if (!preset) return { model: key, dimensions: 0 }
  return { model: preset.id, dimensions: preset.dimensions }
}
