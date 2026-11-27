import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { getAdminSettings, saveSettingsSection } from '@/lib/admin/settings.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 설정 저장
// PATCH /api/admin/settings  { section, values }  → { settings }
//   section: shipping | schedule | commission | business | recipients | alimtalk | reviewPoints
export const PATCH = handle(async (request) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  // 바꾸기 전 값도 남깁니다. (수수료·배송비를 누가 얼마에서 얼마로 바꿨는지)
  const before = await getAdminSettings().catch(() => null)
  const result = await saveSettingsSection(body?.section, body?.values)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  const section = String(body.section)
  const key = section === 'commission' ? 'commissionRate' : section // 화면 값에서 수수료만 이름이 다릅니다
  audit(admin, { action: `settings.${section}`, targetType: 'site_settings', before: before?.[key], after: result.settings?.[key] ?? body.values })
  return Response.json(result)
})
