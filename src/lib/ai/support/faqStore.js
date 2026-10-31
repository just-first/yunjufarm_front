import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 관리자가 확인하고 단 "질문과 답변"입니다. (관리자 · 챗봇 관리 · 캐시 답변)
//
// 두 가지로 쓰입니다.
//   1) 같은 질문이 다시 오면 AI를 부르지 않고 이 답변을 그대로 보냅니다. (findCachedAnswer)
//   2) 표현이 다른 비슷한 질문에도 답할 수 있게 상추봇 프롬프트에 근거로 넣습니다.
// 그래서 answer에는 고객에게 그대로 보여 줄 문장을 적어야 합니다.
//
// faq.js는 개발자가 코드로 관리하는 "답하는 방법" 목록이고, 여기는 운영 중 쌓이는 실제 답변입니다.
//
// Supabase의 public.chatbot_cache에 저장합니다. (0006 + 0010_chatbot_cache_source.sql)
//   { id, question, answer, hits, source_message_id, updated_at }
//   source_message_id: 이 답변을 달게 만든 상담 기록(chat_messages)의 id

// 전부 시스템 프롬프트에 들어가므로 개수와 길이를 묶어 둡니다.
const MAX_ITEMS = 100
const LIMITS = { question: 200, answer: 800 }

const clean = (value, max) => String(value ?? '').trim().slice(0, max)

// "배송비 얼마예요?"와 "배송비 얼마예요"를 같은 질문으로 봅니다.
// 띄어쓰기·문장부호·대소문자만 무시하고, 뜻이 같은 다른 표현은 AI가 프롬프트로 처리합니다.
export const normalizeQuestion = (text) =>
  String(text ?? '').toLowerCase().replace(/[\s?!.,~·…"'()[\]]/g, '')

/** 관리자가 단 답변 전체 (오래된 것부터). 100개 이하라 한 번에 읽습니다. */
export async function listCachedAnswers() {
  return must(await db().from('chatbot_cache').select('*').order('updated_at'))
}

/** 질문과 똑같은(띄어쓰기·문장부호 무시) 캐시 답변을 찾습니다. */
export async function findCachedAnswer(question) {
  const key = normalizeQuestion(question)
  if (!key) return null
  return (await listCachedAnswers()).find((c) => normalizeQuestion(c.question) === key) ?? null
}

/**
 * 캐시 답변을 보낼 때마다 사용 횟수를 올립니다. 관리자 화면의 "사용 횟수"입니다.
 * 읽고 쓰는 사이에 다른 요청이 끼면 1회가 빠질 수 있지만 통계용이라 감수합니다.
 */
export async function bumpHits(cached) {
  try {
    must(await db().from('chatbot_cache').update({ hits: cached.hits + 1 }).eq('id', cached.id))
  } catch (error) {
    console.error('[chatbot_cache] 사용 횟수 저장 실패', error)
  }
}

function checkFields(question, answer) {
  if (!question) return '질문(question)을 적어 주세요.'
  if (!answer) return '답변(answer)을 적어 주세요. 고객에게 그대로 보여 줄 문장으로 적습니다.'
  return null
}

const duplicateOf = (list, question, exceptId) =>
  list.find((c) => c.id !== exceptId && normalizeQuestion(c.question) === normalizeQuestion(question))

/**
 * @param {{question: string, answer: string, source_message_id?: string}} body
 * @returns {Promise<{error: string, status?: number} | {item: object}>}
 */
export async function addCachedAnswer(body) {
  const question = clean(body?.question, LIMITS.question)
  const answer = clean(body?.answer, LIMITS.answer)
  const invalid = checkFields(question, answer)
  if (invalid) return { error: invalid }

  const list = await listCachedAnswers()
  if (list.length >= MAX_ITEMS) {
    return { error: `캐시 답변은 ${MAX_ITEMS}개까지 넣을 수 있어요. 안 쓰는 것을 지워 주세요.` }
  }
  if (duplicateOf(list, question)) {
    return { error: '같은 질문이 이미 캐시 답변에 있습니다. 캐시 답변 탭에서 수정하세요.', status: 409 }
  }
  // 상담 기록 하나에는 답변 하나만 답니다. 질문을 다듬어 다시 등록하면 비슷한 답이 두 벌 쌓입니다.
  // (DB에도 같은 규칙의 unique 인덱스가 있습니다)
  const sourceId = clean(body?.source_message_id, 64) || null
  if (sourceId && list.some((c) => c.source_message_id === sourceId)) {
    return { error: '이 상담에는 이미 답변이 달려 있습니다. 캐시 답변 탭에서 수정하세요.', status: 409 }
  }

  const item = must(
    await db()
      .from('chatbot_cache')
      .insert({ question, answer, source_message_id: sourceId })
      .select()
      .single(),
  )
  return { item }
}

/** @returns {Promise<{error: string, status?: number} | {item: object}>} */
export async function updateCachedAnswer(id, body) {
  const list = await listCachedAnswers()
  const current = list.find((c) => c.id === id)
  if (!current) return { error: '캐시 답변을 찾을 수 없습니다.', status: 404 }

  const question = body?.question === undefined ? current.question : clean(body.question, LIMITS.question)
  const answer = body?.answer === undefined ? current.answer : clean(body.answer, LIMITS.answer)
  const invalid = checkFields(question, answer)
  if (invalid) return { error: invalid }
  if (duplicateOf(list, question, id)) return { error: '같은 질문이 이미 캐시 답변에 있습니다.', status: 409 }

  const item = must(
    await db()
      .from('chatbot_cache')
      .update({ question, answer, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single(),
  )
  return { item }
}

/** @returns {Promise<boolean>} 지웠으면 true */
export async function removeCachedAnswer(id) {
  const rows = must(await db().from('chatbot_cache').delete().eq('id', id).select('id'))
  return rows.length > 0
}
