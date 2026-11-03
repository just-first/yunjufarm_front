import { after } from 'next/server'
import { deleteChatbotItem, readChatbotRequest, replyResult, updateChatbotItem } from '@/lib/admin/chatbot.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 챗봇 관리. kind: knowledge(공통 지식) | buttons(빠른 버튼)
// PATCH  /api/admin/chatbot/:kind/:id   고치기 (켜기·끄기 포함) → { item }
// DELETE /api/admin/chatbot/:kind/:id   삭제                   → { ok }

const reindex = (kind) => kind === 'knowledge' && after(() => refreshKnowledge({ force: true }))

export const PATCH = handle(async (request, { params }) => {
  const { response, admin, kind, id, body } = await readChatbotRequest(request, params)
  if (response) return response
  const result = await updateChatbotItem(kind, id, body, admin.id)
  if (!result.error) reindex(kind)
  return replyResult(result)
})

export const DELETE = handle(async (request, { params }) => {
  const { response, kind, id } = await readChatbotRequest(request, params)
  if (response) return response
  const result = await deleteChatbotItem(kind, id)
  if (!result.error) reindex(kind)
  return replyResult(result)
})
