import { after } from 'next/server'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { removeCachedAnswer, updateCachedAnswer } from '@/lib/ai/support/faqStore.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자가 단 캐시 답변(chatbot_cache)을 고치거나 지웁니다. (faq.js 기본 목록은 코드에서 수정)
// PATCH  /api/ai/faq/:id  { question?, answer? }
// DELETE /api/ai/faq/:id

export const PATCH = handle(async (request, { params }) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const { id } = await params
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result = await updateCachedAnswer(id, body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
  return Response.json({ item: result.item })
})

export const DELETE = handle(async (request, { params }) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const { id } = await params
  if (!(await removeCachedAnswer(id))) return Response.json({ error: '캐시 답변을 찾을 수 없습니다.' }, { status: 404 })
  after(() => refreshKnowledge({ force: true })) // 상추봇 검색 색인에 바로 반영
  return new Response(null, { status: 204 })
})
