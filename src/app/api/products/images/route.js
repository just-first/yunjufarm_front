import { handle } from '@/lib/api/handle.js'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { getSellerAccount } from '@/lib/catalog/sellerAccount.js'
import { uploadProductImage } from '@/lib/catalog/productImages.js'

// POST /api/products/images   multipart: file(사진), farmerId
//   응답: { url } — 상품을 저장할 때 images: [{ slot, url }]로 함께 보냅니다.
//
// 생산자 로그인이 붙기 전이라 누구나 부를 수 있어 IP별로 횟수를 묶습니다.

const limited = createRateLimiter({ limit: 30, windowMs: 60_000 })

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '잠시 후 다시 올려 주세요.' }, { status: 429 })

  let form
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: '사진을 받지 못했어요.' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) return Response.json({ error: '사진을 골라 주세요.' }, { status: 400 })

  const account = await getSellerAccount(form.get('farmerId') || undefined)
  if (!account) return Response.json({ error: '농가 정보를 찾을 수 없습니다.' }, { status: 404 })

  const result = await uploadProductImage(file, account.farmer.sellerId)
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json({ url: result.url }, { status: 201 })
})
