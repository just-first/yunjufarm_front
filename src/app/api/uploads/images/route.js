import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { isImageKind, uploadUserImage } from '@/lib/storage/userImages.js'

// 손님 사진 올리기 (구매 후기·1:1 문의)
// POST /api/uploads/images   multipart: file(사진), kind('review' | 'inquiry')
//   응답: { url, path } — 구매 후기는 url을, 1:1 문의는 path를 저장할 때 images로 함께 보냅니다.
// 로그인이 필요하고, 저장 공간을 쓰므로 횟수도 묶습니다. (src/lib/api/quota.js)

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

  const blocked = await takeQuota(request, 'upload')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  let form
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: '사진을 받지 못했어요.' }, { status: 400 })
  }
  const file = form.get('file')
  const kind = String(form.get('kind') ?? '')
  if (!(file instanceof File)) return Response.json({ error: '사진을 골라 주세요.' }, { status: 400 })
  if (!isImageKind(kind)) return Response.json({ error: '사진을 올릴 곳을 알 수 없어요.' }, { status: 400 })

  const result = await uploadUserImage(kind, file, user.id)
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json(result, { status: 201 })
})
