import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { describeCartProducts, MAX_CART_LINES } from './cartProducts.js'

// 로그인한 회원의 장바구니(cart_items)입니다. 화면은 줄을 { productId: slug, option: 단위 이름, qty }로 다루고,
// DB에는 단위 id(option_id)로 저장합니다. 판매자가 단위 이름을 고쳐도 담아 둔 줄은 그대로 이어집니다.
// 비로그인 장바구니는 브라우저에 두었다가 로그인하면 화면이 합쳐서 saveCart로 올립니다. (CartContext)

export const MAX_QTY = 99

/** @returns {Promise<{productId: string, option: string, qty: number}[]>} 담은 순서대로 */
export async function getCart(userId) {
  const rows = must(
    await db()
      .from('cart_items')
      .select('qty, added_at, option:product_options(label, is_active, product:products(slug))')
      .eq('user_id', userId)
      .order('added_at', { ascending: true }),
  )
  return rows
    .filter((r) => r.option?.is_active !== false && r.option?.product?.slug)
    .map((r) => ({ productId: r.option.product.slug, option: r.option.label, qty: r.qty }))
}

/**
 * 장바구니 전체를 items로 바꿉니다. 손님에게 보이지 않는 상품·없는 단위는 버립니다.
 * 같은 줄이 여러 번 오면 수량을 합칩니다.
 * @returns {Promise<{productId: string, option: string, qty: number}[]>} 저장된 장바구니
 */
export async function saveCart(userId, items) {
  const list = Array.isArray(items) ? items.slice(0, MAX_CART_LINES) : []
  const products = await describeCartProducts(list.map((it) => it?.productId))

  const byOption = new Map()
  for (const it of list) {
    const option = products[it?.productId]?.options.find((o) => o.label === it.option)
    const qty = Math.trunc(Number(it?.qty))
    if (!option || !(qty > 0)) continue
    byOption.set(option.id, Math.min(MAX_QTY, (byOption.get(option.id) ?? 0) + qty))
  }

  // 화면(CartContext)이 저장 요청을 한 번에 하나씩 순서대로 보냅니다.
  // 담을 줄을 먼저 저장하고 빠진 줄을 지웁니다. 중간에 실패해도 담은 상품이 사라지지 않게요.
  if (byOption.size) {
    must(
      await db()
        .from('cart_items')
        .upsert(
          [...byOption].map(([optionId, qty]) => ({ user_id: userId, option_id: optionId, qty })),
          { onConflict: 'user_id,option_id' },
        ),
    )
  }
  const current = must(await db().from('cart_items').select('id, option_id').eq('user_id', userId))
  const removed = current.filter((r) => !byOption.has(r.option_id)).map((r) => r.id)
  if (removed.length) must(await db().from('cart_items').delete().in('id', removed))
  return getCart(userId)
}
