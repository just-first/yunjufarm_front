import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { listWishProducts, listWishSlugs, setWish } from '@/lib/shop/wishlist.js'

// 찜. 로그인한 회원만 씁니다.
//
// GET  /api/wishlist                         → { ids: [slug] }
// GET  /api/wishlist?products=1              → { ids, products: [상품 카드] }  (마이페이지 찜 탭)
// POST /api/wishlist  { productId, on }      → { ids }   productId는 상품 slug

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const withProducts = new URL(request.url).searchParams.get('products') === '1'
  const [ids, products] = await Promise.all([
    listWishSlugs(user.id),
    withProducts ? listWishProducts(user.id) : null,
  ])
  return Response.json(withProducts ? { ids, products } : { ids })
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  const result = await setWish(user.id, body?.productId, body?.on !== false)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
