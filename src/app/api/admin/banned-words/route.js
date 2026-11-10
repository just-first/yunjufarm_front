import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { addBannedWord } from '@/lib/admin/bannedWords.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 금지어 사전
// POST /api/admin/banned-words  { word, category, reason } → { item }

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  const result = await addBannedWord(body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json(result, { status: 201 })
})
