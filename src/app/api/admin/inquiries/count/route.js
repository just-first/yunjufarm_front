import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { countWaitingSiteInquiries } from '@/lib/admin/inquiryCount.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 사이드바 '문의 관리' 옆 숫자
// GET /api/admin/inquiries/count  → { waiting } (관리자가 답해야 하는 1:1 문의 중 답변 대기 수)

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  return Response.json({ waiting: await countWaitingSiteInquiries() }, { headers: { 'Cache-Control': 'no-store' } })
})
