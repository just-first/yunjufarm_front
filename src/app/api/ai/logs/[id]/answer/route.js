import { after } from 'next/server'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { getChatMessage } from '@/lib/ai/support/chatLog.js'
import { addCachedAnswer } from '@/lib/ai/support/faqStore.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 상추봇이 답하지 못한 상담에 관리자가 답변을 답니다. (관리자 전용)
//
// POST /api/ai/logs/:id/answer  { answer, question? }
//   answer: 고객에게 그대로 보여 줄 답변
//   question: 비우면 고객이 실제로 한 질문을 그대로 씁니다. 오타를 고치거나
//             더 일반적인 표현으로 다듬고 싶을 때만 넣으세요.
//
// chatbot_cache에 source_message_id = :id 로 저장되고, 다음 질문부터 바로 반영됩니다.

export const POST = handle(async (request, { params }) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const { id } = await params
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const message = await getChatMessage(id)
  if (!message) return Response.json({ error: '상담 기록을 찾을 수 없습니다.' }, { status: 404 })

  const result = await addCachedAnswer({
    question: body?.question?.trim() || message.question,
    answer: body?.answer,
    source_message_id: message.id,
  })
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
  return Response.json({ item: result.item }, { status: 201 })
})
