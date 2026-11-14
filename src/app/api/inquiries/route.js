import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { findSellerProduct } from '@/lib/catalog/sellerProducts.js'
import { createProductInquiry, createSiteInquiry, listMyInquiries, listProductInquiries } from '@/lib/shop/inquiries.js'

// 문의
//
// GET  /api/inquiries?product=slug   → { items }  상품 Q&A (누구나. 비밀글은 쓴 사람에게만 내용이 보임)
// GET  /api/inquiries?mine=1         → { items }  내가 쓴 문의 (로그인)
// POST /api/inquiries  { kind: 'product', productId, body, secret }         상품 문의 → 판매자
//                      { kind: 'site', category, title, body, images? }     1:1 문의 → 관리자 (images: 사진 경로 최대 3장)
//   응답: { id }

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async (request) => {
  const params = new URL(request.url).searchParams
  const user = await getServerUser()

  if (params.get('mine') === '1') {
    if (!user) return needLogin()
    return Response.json({ items: await listMyInquiries(user.id) })
  }

  const product = await findSellerProduct(params.get('product') ?? '', { publicOnly: true })
  if (!product) return Response.json({ error: '상품을 찾을 수 없어요.' }, { status: 404 })
  return Response.json({ items: await listProductInquiries(product.id, user?.id ?? null) })
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })

  const result =
    body.kind === 'product'
      ? await createProductInquiry(user.id, body)
      : body.kind === 'site'
        ? await createSiteInquiry(user.id, body)
        : { error: '문의 종류가 잘못됐어요.', status: 400 }
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result, { status: 201 })
})
