import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { uploadBannerImage } from '@/lib/catalog/productImages.js'

// POST /api/admin/banner-image   multipart: file(사진)
//   응답: { url } — 관리자 → 콘텐츠 관리 → 메인 배너의 '이미지'에 넣어 저장합니다.
//
// 관리자 로그인이 필요하고, 저장 공간을 쓰므로 상품 사진과 같은 횟수 제한을 둡니다. (src/lib/api/quota.js)

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const blocked = await takeQuota(request, 'upload')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  let form
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: '사진을 받지 못했어요.' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) return Response.json({ error: '사진을 골라 주세요.' }, { status: 400 })

  const result = await uploadBannerImage(file)
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json({ url: result.url }, { status: 201 })
})
