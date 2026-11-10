import { after } from 'next/server'
import { createChatbotItem, readChatbotRequest, reorderQuickButtons, replyResult } from '@/lib/admin/chatbot.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 챗봇 관리. kind: knowledge(공통 지식) | buttons(빠른 버튼)
// POST  /api/admin/chatbot/:kind    새 항목                     → { item }
// PATCH /api/admin/chatbot/buttons  순서 바꾸기 { ids: [...] }   → { items }

export const POST = handle(async (request, { params }) => {
  const { response, admin, kind, body } = await readChatbotRequest(request, params)
  if (response) return response
  const result = await createChatbotItem(kind, body, admin.id)
  // 공통 지식은 상추봇 검색 색인에 바로 반영합니다.
  if (!result.error && kind === 'knowledge') after(() => refreshKnowledge({ force: true }))
  return replyResult(result, 201)
})

export const PATCH = handle(async (request, { params }) => {
  const { response, kind, body } = await readChatbotRequest(request, params)
  if (response) return response
  if (kind !== 'buttons') return Response.json({ error: '순서는 빠른 버튼만 바꿀 수 있습니다.' }, { status: 400 })
  return replyResult(await reorderQuickButtons(body?.ids))
})
