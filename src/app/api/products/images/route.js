import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { requireSeller, requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { uploadProductImage } from '@/lib/catalog/productImages.js'

// POST /api/products/images   multipart: file(사진), farmerId
//   응답: { url } — 상품을 저장할 때 images: [{ slot, url }]로 함께 보냅니다.
//
// 판매자 로그인이 필요하고, farmerId는 본인 농가만 받습니다. 저장 공간을 쓰므로 횟수도 묶습니다. (src/lib/api/quota.js)

export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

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

  const gate = await requireSellerAccount(form.get('farmerId') || undefined)
  if (gate.error) return gate.error

  const result = await uploadProductImage(file, gate.account.farmer.sellerId)
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json({ url: result.url }, { status: 201 })
})
