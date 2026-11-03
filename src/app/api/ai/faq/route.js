import { after } from 'next/server'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { FAQ } from '@/lib/ai/support/faq.js'
import { addCachedAnswer, listCachedAnswers } from '@/lib/ai/support/faqStore.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 상추봇이 참고하는 "예상 질문과 답변"을 관리합니다. (관리자 전용)
// 저장 형태는 public.chatbot_cache 테이블과 같습니다.
//
// GET  /api/ai/faq   { builtIn: [...faq.js 기본 목록], custom: [...chatbot_cache 행] }
// POST /api/ai/faq   { question, answer } — 미리 예상한 질문을 직접 추가. 다음 질문부터 바로 반영됩니다.
//   answer는 고객에게 그대로 보여 줄 문장입니다. 같은 질문이 오면 AI 없이 이 답을 보냅니다.
//   실제 상담 기록에 답을 다는 건 POST /api/ai/logs/:id/answer를 쓰세요.

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return Response.json({ builtIn: FAQ, custom: await listCachedAnswers() })
})

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  try {
    const result = await addCachedAnswer(body)
    if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
    after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
    return Response.json({ item: result.item }, { status: 201 })
  } catch (error) {
    console.error('[api/ai/faq] 저장 실패', error)
    return Response.json({ error: '저장하지 못했습니다.' }, { status: 500 })
  }
})
