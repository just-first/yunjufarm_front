import { after } from 'next/server'
import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { resolveReport } from '@/lib/admin/products.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 상품 관리 → 신고 처리
// PATCH /api/admin/reports/:id   { action: 'dismiss' | 'hide_product' | 'hide_review' }
//   응답: { item: { id, status, resolution } }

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

  const result = await resolveReport(id, body?.action)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  if (body.action === 'hide_product') after(() => refreshKnowledge({ force: true }))
  return Response.json({ item: result.item })
})
