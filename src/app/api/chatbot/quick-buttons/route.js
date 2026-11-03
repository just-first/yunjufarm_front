import { listActiveQuickButtons } from '@/lib/ai/support/siteKnowledge.js'
import { handle } from '@/lib/api/handle.js'

// 상추봇 채팅창 첫 화면의 빠른 버튼 (관리자 → 챗봇 관리 → 빠른 버튼에서 켠 것만)
// GET /api/chatbot/quick-buttons → { buttons: [{ id, label, message }] }
// 비어 있거나 실패하면 채팅창이 기본 버튼을 씁니다.

export const GET = handle(async () => {
  return Response.json({ buttons: await listActiveQuickButtons() })
})
