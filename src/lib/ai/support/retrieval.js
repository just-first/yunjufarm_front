import 'server-only'
import { createHash } from 'node:crypto'
import { embedDocuments, embedQuery } from '@/lib/ai/embeddings.js'
import { db, must } from '@/lib/db/supabase.js'
import { buildDocuments } from './documents.js'

// 상추봇 RAG: 질문과 관련된 문서만 찾아 프롬프트에 넣습니다.
//
//   색인(syncKnowledge)  documents.js의 문서를 임베딩해 knowledge_chunks에 저장합니다.
//                        search 글의 해시(content_hash)가 같으면 다시 임베딩하지 않아서,
//                        상품을 하나 고치면 그 상품 하나만 임베딩 비용이 듭니다.
//   검색(retrieve)       질문을 임베딩해 search_knowledge()(0014·0015, 벡터+키워드 하이브리드)로
//                        상위 문서를 찾고, 그 문서의 render로 최신 내용을 만들어 돌려줍니다.
//
// 임베딩 차원(768)은 0006의 knowledge_chunks.embedding과 models.js의 기본 임베딩 모델이 같아야 합니다.

// 검색 결과로 가져올 문서 수. 상품 2~3개 + 관련 정책·FAQ가 들어갈 정도입니다.
const MATCH_COUNT = 8
// 색인을 이보다 자주 맞추지 않습니다. 상담 요청마다 DB를 훑지 않게 하기 위해서입니다.
const SYNC_INTERVAL_MS = 60_000

/** 'product:potato' 같은 고정 이름으로 늘 같은 uuid를 만듭니다. (source_id 컬럼이 uuid라서) */
export function stableUuid(key) {
  const h = createHash('sha256').update(key).digest('hex')
  // uuid 형식(8-4-4-4-12)에 맞추고 버전 자리를 5로 둡니다.
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}

const hashOf = (text) => createHash('sha256').update(text).digest('hex')
const rowKey = (sourceType, sourceId) => `${sourceType}:${sourceId}`
// knowledge_chunks의 unique 키(0014)와 같은 조합입니다. 조각은 문서당 하나라 chunk_index는 늘 0입니다.
const syncKey = (r) => `${r.source_type}:${r.source_id}:${r.section}`

/**
 * 문서 목록과 knowledge_chunks를 맞춥니다. 바뀐 문서만 임베딩하고, 사라진 문서는 검색에서 뺍니다.
 *
 * @param {Array<object>} docs buildDocuments() 결과
 * @returns {Promise<{embedded: number, deactivated: number, total: number}>}
 */
async function syncDocuments(docs) {
  const existing = must(
    await db().from('knowledge_chunks').select('id, source_type, source_id, section, content_hash, is_active'),
  )
  const byKey = new Map(existing.map((r) => [syncKey(r), r]))

  const rows = docs.map((d) => ({
    source_type: d.sourceType,
    source_id: stableUuid(d.key),
    section: d.section,
    chunk_index: 0,
    content: d.search,
    content_hash: hashOf(d.search),
    is_active: true,
  }))

  const changed = rows.filter((r) => byKey.get(syncKey(r))?.content_hash !== r.content_hash)
  // 내용은 그대로인데 꺼져 있던 문서(다시 판매하는 상품 등)는 임베딩 없이 켜기만 합니다.
  const revived = rows
    .map((r) => byKey.get(syncKey(r)))
    .filter((old, i) => old && !old.is_active && old.content_hash === rows[i].content_hash)
  if (revived.length) {
    must(await db().from('knowledge_chunks').update({ is_active: true }).in('id', revived.map((r) => r.id)))
  }
  if (changed.length) {
    const vectors = await embedDocuments(changed.map((r) => r.content))
    const upserts = changed.map((r, i) => ({
      ...r,
      // pgvector는 '[0.1,0.2,…]' 글자 형식을 받습니다.
      embedding: `[${vectors[i].join(',')}]`,
      updated_at: new Date().toISOString(),
    }))
    must(
      await db()
        .from('knowledge_chunks')
        .upsert(upserts, { onConflict: 'source_type,source_id,section,chunk_index' }),
    )
  }

  // 숨김·삭제된 상품, 지운 관리자 답변처럼 목록에서 빠진 문서는 지우지 않고 검색에서만 뺍니다.
  const live = new Set(rows.map(syncKey))
  const stale = existing.filter((r) => r.is_active && !live.has(syncKey(r)))
  if (stale.length) {
    must(await db().from('knowledge_chunks').update({ is_active: false }).in('id', stale.map((r) => r.id)))
  }

  return { embedded: changed.length, revived: revived.length, deactivated: stale.length, total: rows.length }
}

let lastSync = 0
let running = null

/**
 * 색인을 최신으로 맞춥니다. 최근 1분 안에 맞췄으면 건너뜁니다(force면 바로).
 * 동시에 여러 번 불려도 한 번만 돕니다. 실패해도 throw하지 않고 로그만 남깁니다.
 *
 * 문서 원본은 맞출 차례일 때만 읽도록 함수로 받습니다. 원본을 못 읽으면 맞추지 않습니다 —
 * 빈 목록으로 맞추면 생산자 상품·관리자 답변이 전부 검색에서 빠지기 때문입니다.
 *
 * @param {() => Promise<object>} loadSources buildDocuments()에 넘길 { sellerProducts, cached }를 읽는 함수
 * @param {{force?: boolean}} [options]
 */
export async function syncKnowledge(loadSources, { force = false } = {}) {
  // 돌고 있는 동기화는 방금 바뀐 내용을 읽기 전에 시작했을 수 있어, force면 끝난 뒤 한 번 더 돕니다.
  if (running) return force ? running.then(() => syncKnowledge(loadSources, { force })) : running
  if (!force && Date.now() - lastSync < SYNC_INTERVAL_MS) return null
  running = loadSources()
    .then((sources) => syncDocuments(buildDocuments(sources)))
    .then((result) => {
      lastSync = Date.now()
      if (result.embedded || result.revived || result.deactivated) console.log('[상추봇 RAG] 색인 갱신', result)
      return result
    })
    .catch((error) => {
      console.error('[상추봇 RAG] 색인 갱신 실패', error.message)
      return null
    })
    .finally(() => {
      running = null
    })
  return running
}

/**
 * 질문과 관련된 문서를 찾습니다.
 *
 * 임베딩이 안 되면(키 없음 등) 키워드 검색만 합니다. 검색 자체가 안 되거나(DB 없음)
 * 색인이 비어 아무것도 못 찾으면 null을 돌려주고, 부르는 쪽이 전체 정보로 대신 답합니다.
 *
 * @param {string} query 검색할 글 (보통 최근 질문)
 * @param {object} sources buildDocuments()에 넘길 { sellerProducts, cached }
 * @param {{signal?: AbortSignal}} [options]
 * @returns {Promise<Array<object> | null>} 관련 문서 (점수 높은 순)
 */
export async function retrieve(query, sources, { signal } = {}) {
  const docs = buildDocuments(sources)
  const byId = new Map(docs.map((d) => [rowKey(d.sourceType, stableUuid(d.key)), d]))

  let vector = null
  try {
    vector = await embedQuery(query, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    console.error('[상추봇 RAG] 질문 임베딩 실패, 키워드로만 찾습니다', error.message)
  }

  let hits
  try {
    hits = must(
      await db().rpc('search_knowledge', {
        query_text: query,
        query_embedding: vector && `[${vector.join(',')}]`,
        match_count: MATCH_COUNT,
      }),
    )
  } catch (error) {
    console.error('[상추봇 RAG] 검색 실패, 전체 정보로 답합니다', error.message)
    return null
  }

  // 색인이 아직 문서 목록을 못 따라온 경우(방금 지운 상품 등)는 건너뜁니다.
  const found = [...new Set(hits.map((h) => byId.get(rowKey(h.source_type, h.source_id))).filter(Boolean))]
  return found.length ? found : null
}
