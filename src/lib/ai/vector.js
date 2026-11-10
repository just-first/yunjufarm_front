// 벡터 계산만 하는 순수 함수 모음입니다. 네트워크도 키도 쓰지 않아서
// 서버·클라이언트·스크립트 어디서든 import 할 수 있습니다.
//
// 벡터를 만드는 건 `./embeddings.js`(서버 전용), 만든 벡터로 검색하는 건 여기입니다.

/**
 * 두 벡터가 얼마나 비슷한지 -1~1 사이 수로 돌려줍니다. 1에 가까울수록 비슷합니다.
 *
 * 길이가 1로 정규화된 벡터끼리는 내적만 해도 코사인 유사도와 같지만,
 * 정규화 여부를 호출하는 쪽이 늘 신경 쓰게 하고 싶지 않아 나눗셈까지 합니다.
 */
export function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    throw new Error(`벡터 길이가 다릅니다: ${a.length} vs ${b.length}. 같은 모델로 만든 벡터인지 확인하세요.`)
  }
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

/**
 * 벡터 길이를 1로 맞춥니다.
 *
 * gemini-embedding-001처럼 차원을 줄여서(MRL) 받은 벡터는 길이가 1이 아니라서,
 * 정규화하지 않으면 유사도 비교가 미묘하게 어긋납니다.
 */
export function normalize(vector) {
  let sum = 0
  for (const v of vector) sum += v * v
  const length = Math.sqrt(sum)
  if (length === 0) return vector
  return vector.map((v) => v / length)
}

/**
 * 질문 벡터와 가장 비슷한 항목을 찾아 점수 높은 순으로 돌려줍니다.
 *
 *   const hits = searchVectors(questionVector, chunks, { topK: 3, minScore: 0.5 })
 *   // [{ item: {...}, score: 0.82 }, ...]
 *
 * @param {number[]} queryVector 질문을 임베딩한 벡터
 * @param {Array<object>} items 비교할 항목들. 각 항목에 벡터가 들어 있어야 합니다
 * @param {object} [options]
 * @param {number} [options.topK=5] 몇 개까지 돌려줄지
 * @param {number} [options.minScore=0] 이 점수보다 낮으면 버립니다
 * @param {(item: object) => number[]} [options.getVector] 항목에서 벡터를 꺼내는 함수 (기본: item.vector)
 * @returns {Array<{item: object, score: number}>}
 */
export function searchVectors(queryVector, items, options = {}) {
  const { topK = 5, minScore = 0, getVector = (item) => item.vector } = options

  return items
    .map((item) => ({ item, score: cosineSimilarity(queryVector, getVector(item)) }))
    .filter((hit) => hit.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

/**
 * 긴 글을 임베딩하기 좋은 크기로 자릅니다.
 *
 * 문단(빈 줄) 경계를 지키며 모으다가 한도를 넘으면 새 조각을 시작합니다.
 * 문장 중간에서 끊으면 그 조각의 뜻이 흐려져 검색 품질이 떨어지기 때문입니다.
 *
 * @param {string} text 자를 글
 * @param {object} [options]
 * @param {number} [options.maxChars=1000] 조각 하나의 최대 길이
 * @param {number} [options.overlap=100] 앞 조각 끝을 얼마나 겹쳐 넣을지 (문맥 유지용)
 * @returns {string[]}
 */
export function chunkText(text, options = {}) {
  const { maxChars = 1000, overlap = 100 } = options
  // overlap이 maxChars 이상이면 아래 while에서 길이가 줄지 않아 무한 루프가 됩니다.
  if (overlap >= maxChars) throw new Error('overlap은 maxChars보다 작아야 합니다.')

  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const chunks = []
  let current = ''

  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length + 2 > maxChars) {
      chunks.push(current)
      current = overlap > 0 ? `${current.slice(-overlap)}\n\n${paragraph}` : paragraph
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph
    }

    // 문단 하나가 한도보다 길면 문단 경계만으로는 못 줄이니 길이로 자릅니다.
    while (current.length > maxChars) {
      chunks.push(current.slice(0, maxChars))
      current = current.slice(maxChars - overlap)
    }
  }

  if (current) chunks.push(current)
  return chunks
}
