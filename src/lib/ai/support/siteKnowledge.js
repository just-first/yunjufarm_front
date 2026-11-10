import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 관리자가 DB에 적은 상담 근거: 챗봇 관리 → 공통 지식(chatbot_knowledge), 콘텐츠 관리 → FAQ(faqs).
// 상추봇 프롬프트(prompt.js)와 검색 색인(documents.js)에 코드 속 FAQ(faq.js)와 함께 들어갑니다.

export async function listActiveKnowledge() {
  return must(
    await db().from('chatbot_knowledge').select('id, title, body').eq('active', true).order('updated_at', { ascending: false }),
  )
}

export async function listSiteFaqs() {
  return must(await db().from('faqs').select('id, category, question, answer').order('sort_order'))
}

/** 채팅창 첫 화면 버튼. 켜 둔 것만 순서대로 */
export async function listActiveQuickButtons() {
  return must(await db().from('chatbot_quick_buttons').select('id, label, message').eq('active', true).order('sort_order'))
}

export const knowledgeBlock = (k) => `### ${k.title}\n${k.body}`
export const siteFaqBlock = (f) => `- [${f.category ?? '기타'}] Q. ${f.question}\n  A. ${f.answer}`
