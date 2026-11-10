import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 상추봇 상담 기록입니다. 관리자가 "답을 못 한 질문"을 찾아 답변을 달아 주는 데 씁니다.
//
// Supabase의 public.chat_messages에 저장합니다. (0006_support_chatbot.sql)
//   { id, session_id, user_id, question, answer, result, source, created_at }
//   result: ok · failed(근거가 없어 답을 못 함) · unhelpful(고객이 "도움 안 됨"을 누름)
//   source: cache(관리자가 단 답변을 그대로 보냄) · knowledge(교환·환불 같은 정해진 안내, fixedAnswers.js) · ai(모델이 답함)
//
// 관리자가 답변을 달면 chatbot_cache에 source_message_id로 이 기록의 id가 남습니다.
// 그래서 "아직 답변이 안 달린 실패 질문"은 cache에 자기 id가 없는 failed·unhelpful 기록입니다.

export const CHAT_RESULTS = ['ok', 'failed', 'unhelpful']

// 상추봇이 "채팅에 개인정보를 남기지 말라"고 안내해도 적는 고객이 있습니다.
// 관리자 화면에 그대로 남지 않게 저장 전에 전화번호·이메일을 가립니다.
function maskPersonal(text) {
  return text
    .replace(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '010-****-****')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '***@***')
}

/**
 * 상담 한 건을 기록합니다. 실패해도 상담 자체는 계속되도록 오류를 삼킵니다.
 *
 * @param {object} row
 * @param {string} row.id 라우트가 미리 만든 id (응답 헤더로 고객에게 먼저 보내기 때문)
 * @param {string} row.session_id
 * @param {string} row.question
 * @param {string} row.answer
 * @param {'ok'|'failed'} row.result
 * @param {'cache'|'knowledge'|'ai'} row.source
 */
export async function logChat({ id, session_id, question, answer, result, source }) {
  try {
    must(
      await db().from('chat_messages').insert({
        id,
        session_id,
        user_id: null, // 로그인이 붙으면 auth.uid()
        question: maskPersonal(question),
        answer: maskPersonal(answer),
        result,
        source,
      }),
    )
  } catch (error) {
    console.error('[chatLog] 상담 기록 실패', error)
  }
}

/** 고객이 "도움 안 됨"을 눌렀을 때. 이미 failed인 기록은 그대로 둡니다. */
export async function markUnhelpful(id) {
  const found = await getChatMessage(id)
  if (!found) return false
  if (found.result === 'ok') {
    must(await db().from('chat_messages').update({ result: 'unhelpful' }).eq('id', id).eq('result', 'ok'))
  }
  return true
}

export async function getChatMessage(id) {
  return must(await db().from('chat_messages').select('*').eq('id', id).maybeSingle())
}

/**
 * 상담 기록 목록. 최근 것이 앞입니다.
 *
 * @param {object} [filter]
 * @param {string[]} [filter.results] 지정하면 그 결과만 (예: ['failed', 'unhelpful'])
 * @param {Set<string>} [filter.excludeIds] 빼고 볼 id (이미 답변이 달린 기록)
 * @param {number} [filter.limit]
 */
export async function listChatMessages({ results, excludeIds, limit = 500 } = {}) {
  let query = db().from('chat_messages').select('*').order('created_at', { ascending: false }).limit(limit)
  if (results) query = query.in('result', results)
  if (excludeIds?.size) query = query.not('id', 'in', `(${[...excludeIds].join(',')})`)
  return must(await query)
}
