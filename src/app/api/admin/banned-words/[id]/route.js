import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { deleteBannedWord } from '@/lib/admin/bannedWords.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 금지어 사전
// DELETE /api/admin/banned-words/:id → { ok }

export const DELETE = handle(async (request, { params }) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const { id } = await params
  const result = await deleteBannedWord(id)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json(result)
})
