import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { saveSettingsSection } from '@/lib/admin/settings.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 설정 저장
// PATCH /api/admin/settings  { section, values }  → { settings }
//   section: shipping | schedule | commission | business | recipients | alimtalk | reviewPoints
export const PATCH = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const body = await request.json().catch(() => null)
  const result = await saveSettingsSection(body?.section, body?.values)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
