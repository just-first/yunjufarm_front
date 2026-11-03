import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { SHIPPING_RULES } from '@/data/shipping.js'
import { listStoreProducts } from '@/lib/catalog/storefront.js'
import { listSellerProducts } from '@/lib/catalog/sellerProducts.js'

// 장바구니·주문서가 줄마다 가격·재고·판매자·배송비를 계산할 때 쓰는 상품 정보입니다.
// 장바구니에는 상품(slug)·단위 이름·수량만 담고, 가격·재고는 볼 때마다 여기서 다시 읽습니다.
// (판매자가 가격을 바꾸면 장바구니에도 바로 반영)
//
// 손님에게 보이는 상품(판매 중·품절, 운영 중인 판매자)만 돌려줍니다. 숨김·삭제된 상품은 빠지고,
// 화면은 그런 줄을 '판매하지 않는 상품'으로 보여 줍니다.

export const MAX_CART_LINES = 50

/**
 * @param {string[]} slugs 상품 slug(화면의 상품 id)
 * @returns {Promise<Record<string, CartProduct>>} slug → 상품 정보
 *
 * @typedef {object} CartProduct
 * @property {string} id slug
 * @property {string} uuid
 * @property {string} name
 * @property {string|null} image
 * @property {boolean} soldOut 상품 전체가 품절
 * @property {number|null} maxQty 한 번에 살 수 있는 최대 수량
 * @property {{id: string, label: string, price: number|null, stock: number}[]} options 판매 중인 단위
 * @property {{id: string, name: string, fee: number, freeOver: number}} seller 배송비는 판매자마다 따로
 */
export async function describeCartProducts(slugs) {
  const wanted = [...new Set(slugs.filter((s) => typeof s === 'string' && s))].slice(0, MAX_CART_LINES)
  if (!wanted.length) return {}

  const [cards, rows] = await Promise.all([
    listStoreProducts({ slugs: wanted }),
    listSellerProducts({ status: 'public', slugs: wanted }),
  ])
  if (!cards.length) return {}

  const rowBySlug = new Map(rows.map((r) => [r.slug, r]))
  const sellerIds = [...new Set(rows.map((r) => r.seller_id))]
  const sellers = must(
    await db()
      .from('seller_profiles')
      .select('user_id, shop_name, shipping_fee, free_shipping_over')
      .in('user_id', sellerIds),
  )
  const sellerById = new Map(sellers.map((s) => [s.user_id, s]))

  return Object.fromEntries(
    cards.map((card) => {
      const row = rowBySlug.get(card.id)
      const seller = sellerById.get(row.seller_id)
      return [
        card.id,
        {
          id: card.id,
          uuid: row.id,
          name: card.name,
          image: card.image,
          soldOut: card.soldOut,
          maxQty: row.max_per_order ?? null,
          options: row.options.map((o) => ({
            id: o.id,
            label: o.label,
            price: o.price ?? null,
            stock: card.soldOut ? 0 : Math.max(0, o.stock ?? row.stock ?? 0),
          })),
          seller: {
            id: row.seller_id,
            // 보내는 곳: 상호가 있으면 상호, 없으면 농가 이름
            name: seller?.shop_name || card.farmer.name,
            fee: seller?.shipping_fee ?? SHIPPING_RULES.fee,
            freeOver: seller?.free_shipping_over ?? SHIPPING_RULES.freeOver,
          },
        },
      ]
    }),
  )
}
