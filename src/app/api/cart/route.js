import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { getCart, saveCart } from '@/lib/shop/cart.js'

// 로그인한 회원의 장바구니입니다. 비로그인 장바구니는 브라우저에만 있습니다. (CartContext)
//
// GET /api/cart                    → { items: [{ productId, option, qty }] }
// PUT /api/cart  { items: [...] }  → 장바구니 전체를 바꾸고 저장된 결과 { items }

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return needLogin()
  return Response.json({ items: await getCart(user.id) })
})

export const PUT = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.items)) return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  return Response.json({ items: await saveCart(user.id, body.items) })
})
