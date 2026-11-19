import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { createBannerVideoUpload } from '@/lib/content/bannerVideo.js'

// POST /api/admin/banner-video   JSON: { type, size }  (올릴 파일의 형식·바이트 수)
//   응답: { path, token, url } — 화면이 path·token으로 Supabase Storage(banner-videos)에 바로 올리고,
//   url을 관리자 → 콘텐츠 관리 → 메인 배너의 '영상'에 넣어 저장합니다.
//
// 관리자 로그인이 필요하고, 저장 공간을 쓰므로 사진 올리기와 같은 횟수 제한을 둡니다. (src/lib/api/quota.js)

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const blocked = await takeQuota(request, 'upload')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })

  const result = await createBannerVideoUpload(body)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json(result, { status: 201 })
})
