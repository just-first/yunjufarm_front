import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { CHAT_RESULTS, listChatMessages } from '@/lib/ai/support/chatLog.js'
import { listCachedAnswers } from '@/lib/ai/support/faqStore.js'
import { handle } from '@/lib/api/handle.js'

// 상추봇 상담 기록 (관리자 전용). 행은 public.chat_messages와 같은 모양이고 answered가 붙습니다.
//
// GET /api/ai/logs                          최근 기록 전체
// GET /api/ai/logs?result=failed,unhelpful  답변 실패·도움 안 됨만
// GET /api/ai/logs?pending=1                그중 아직 관리자 답변이 안 달린 것만 (= 할 일 목록)
//
// answered: 이 기록으로 단 캐시 답변(chatbot_cache.source_message_id)이 있으면 그 id

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const params = new URL(request.url).searchParams
  const pending = params.get('pending') === '1'
  const asked = params.get('result')?.split(',').filter((r) => CHAT_RESULTS.includes(r))
  const results = asked?.length ? asked : pending ? ['failed', 'unhelpful'] : undefined

  const cached = await listCachedAnswers()
  const answeredBy = new Map(cached.filter((c) => c.source_message_id).map((c) => [c.source_message_id, c.id]))
  const logs = await listChatMessages({ results, excludeIds: pending ? new Set(answeredBy.keys()) : undefined })

  return Response.json({ logs: logs.map((m) => ({ ...m, answered: answeredBy.get(m.id) ?? null })) })
})
