import { markUnhelpful } from '@/lib/ai/support/chatLog.js'
import { handle } from '@/lib/api/handle.js'

// 고객이 상추봇 답변에 "도움 안 됨"을 눌렀을 때 부릅니다.
// POST /api/ai/feedback  { messageId }  — messageId는 /api/ai 응답에서 받은 값
// 해당 상담 기록이 unhelpful이 되어 관리자 화면의 "도움 안 됨" 목록에 올라갑니다.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const POST = handle(async (request) => {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }
  if (!UUID.test(body?.messageId ?? '')) return Response.json({ error: 'messageId가 필요합니다.' }, { status: 400 })

  if (!(await markUnhelpful(body.messageId))) {
    return Response.json({ error: '상담 기록을 찾을 수 없습니다.' }, { status: 404 })
  }
  return new Response(null, { status: 204 })
})
