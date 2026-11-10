import 'server-only'
import { resolveEmbeddingModel } from './models.js'
import { SITE_NAME } from './openrouter.js'
import { normalize } from './vector.js'

// 문장을 벡터로 바꾸는 서버 전용 모듈입니다. RAG 상담의 '검색' 단계에 씁니다.
//
// 흐름: 안내문을 chunkText()로 자르고 → embedDocuments()로 벡터를 만들어 저장 →
// 질문이 오면 embedQuery()로 질문 벡터를 만들고 → searchVectors()로 비슷한 조각을
// 찾아서 → 그 조각만 근거로 chat()에 넘깁니다.

const API_URL = 'https://openrouter.ai/api/v1/embeddings'

// OpenRouter가 한 번에 받는 양에 한계가 있어 나눠 보냅니다.
const BATCH_SIZE = 64

function apiKey() {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) {
    throw new Error(
      'OPENROUTER_API_KEY가 없습니다. .env.local에 키를 넣고 개발 서버를 다시 시작하세요.',
    )
  }
  return key
}

async function requestBatch(texts, { model, dimensions, inputType, signal }) {
  const res = await fetch(API_URL, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      'Content-Type': 'application/json',
      'X-Title': SITE_NAME,
    },
    body: JSON.stringify({
      model,
      input: texts,
      ...(dimensions > 0 && { dimensions }),
      ...(inputType && { input_type: inputType }),
      encoding_format: 'float',
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`OpenRouter embeddings ${res.status}: ${body.slice(0, 300)}`)
  }

  const data = await res.json()
  // index를 믿고 정렬합니다. 제공자에 따라 순서가 뒤섞여 올 수 있습니다.
  return [...data.data].sort((a, b) => a.index - b.index).map((d) => normalize(d.embedding))
}

/**
 * 문장들을 벡터로 바꿉니다.
 *
 * 차원을 줄여 받은 벡터는 길이가 1이 아니라 유사도 비교가 어긋나므로,
 * 돌려주기 전에 항상 정규화합니다.
 *
 * @param {string | string[]} input 문장 하나 또는 여러 개
 * @param {object} [options]
 * @param {string} [options.model] 별칭('gemini') 또는 모델 ID
 * @param {number} [options.dimensions] 차원 수를 직접 지정 (기본은 모델별 설정값)
 * @param {'search_query' | 'search_document'} [options.inputType] 질문용인지 문서용인지
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<number[] | number[][]>} input이 문자열이면 벡터 하나, 배열이면 벡터 배열
 */
export async function embed(input, options = {}) {
  const single = typeof input === 'string'
  const texts = single ? [input] : input

  if (!texts.length) return single ? [] : []
  if (texts.some((t) => typeof t !== 'string' || !t.trim())) {
    throw new Error('빈 문자열은 임베딩할 수 없습니다.')
  }

  const resolved = resolveEmbeddingModel(options.model)
  const config = {
    model: resolved.model,
    dimensions: options.dimensions ?? resolved.dimensions,
    inputType: options.inputType,
    signal: options.signal,
  }

  const vectors = []
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    vectors.push(...(await requestBatch(texts.slice(i, i + BATCH_SIZE), config)))
  }

  return single ? vectors[0] : vectors
}

/**
 * 저장해 둘 문서 조각을 벡터로 바꿉니다.
 *
 * 질문용과 문서용에 서로 다른 input_type을 쓰는 이유: 제미나이 같은 모델은
 * "짧은 질문"과 "긴 문서"를 다르게 다뤄야 검색이 더 잘 맞습니다.
 */
export function embedDocuments(texts, options = {}) {
  return embed(texts, { ...options, inputType: 'search_document' })
}

/** 사용자 질문을 벡터로 바꿉니다. */
export function embedQuery(text, options = {}) {
  return embed(text, { ...options, inputType: 'search_query' })
}
