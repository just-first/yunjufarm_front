import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { listStoreProducts } from '@/lib/catalog/storefront.js'

// 찜(wishlists, 0025). 로그인한 회원만 씁니다. 화면은 상품을 slug(상품 카드의 id)로 다룹니다.

/** 찜한 상품 slug 목록 (최근에 찜한 것이 앞). 지금은 숨김·삭제된 상품도 slug가 있으면 남깁니다. */
export async function listWishSlugs(userId) {
  const rows = must(
    await db()
      .from('wishlists')
      .select('created_at, product:products(slug)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  )
  return rows.map((r) => r.product?.slug).filter(Boolean)
}

/** 마이페이지 찜 탭에 그릴 상품 카드. 손님에게 보이는 상품만, 최근에 찜한 것이 앞입니다. */
export async function listWishProducts(userId) {
  const rows = must(
    await db().from('wishlists').select('product_id').eq('user_id', userId).order('created_at', { ascending: false }),
  )
  if (!rows.length) return []
  const cards = await listStoreProducts({ ids: rows.map((r) => r.product_id) })
  const order = rows.map((r) => r.product_id)
  const bySlug = new Map(cards.map((c) => [c.id, c]))
  // 카드 id는 slug라서 uuid 순서로 다시 맞춥니다.
  const slugOf = new Map(
    must(await db().from('products').select('id, slug').in('id', order)).map((p) => [p.id, p.slug]),
  )
  return order.map((id) => bySlug.get(slugOf.get(id))).filter(Boolean)
}

/**
 * 찜하기·풀기. 손님에게 보이는 상품만 찜할 수 있습니다(푸는 것은 언제나 됩니다).
 * @returns {Promise<{error: string, status: number} | {ids: string[]}>} 바뀐 뒤의 찜 slug 목록
 */
export async function setWish(userId, slug, on) {
  const product = must(await db().from('products').select('id, status').eq('slug', String(slug ?? '')).maybeSingle())
  if (!product) return { error: '상품을 찾을 수 없어요.', status: 404 }

  if (on) {
    if (!['active', 'soldout'].includes(product.status)) return { error: '지금은 찜할 수 없는 상품이에요.', status: 400 }
    must(
      await db()
        .from('wishlists')
        .upsert({ user_id: userId, product_id: product.id }, { onConflict: 'user_id,product_id', ignoreDuplicates: true }),
    )
  } else {
    must(await db().from('wishlists').delete().eq('user_id', userId).eq('product_id', product.id))
  }
  return { ids: await listWishSlugs(userId) }
}
