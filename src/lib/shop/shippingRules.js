import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { getShippingDefaults } from '@/lib/settings/site.js'

// 화면에 보여 줄 배송 규칙입니다. 발송 요일·마감 시각은 관리자 설정(site_settings),
// 배송비·무료배송 기준은 판매자마다 따로(seller_profiles) 정합니다.
// 판매자의 무료배송 기준이 null이면 '무료배송 없음'입니다. 기본값으로 바꾸지 않습니다.

/**
 * @param {string[]} sellerIds seller_profiles.user_id
 * @returns {Promise<{defaults: object, sellers: Map<string, {shopName: string|null, fee: number, freeOver: number|null}>}>}
 *   판매자 행이 없으면 sellers에서 빠지므로 defaults의 fee·freeOver를 씁니다. (sellerShipping)
 */
export async function getSellerShipping(sellerIds) {
  const ids = [...new Set(sellerIds.filter(Boolean))]
  const [defaults, rows] = await Promise.all([
    getShippingDefaults(),
    ids.length
      ? db().from('seller_profiles').select('user_id, shop_name, shipping_fee, free_shipping_over').in('user_id', ids).then(must)
      : [],
  ])
  const sellers = new Map(
    rows.map((r) => [
      r.user_id,
      { shopName: r.shop_name, fee: r.shipping_fee ?? defaults.fee, freeOver: r.free_shipping_over ?? null },
    ]),
  )
  return { defaults, sellers }
}

/** 판매자 한 명의 배송 규칙 (발송 일정 + 그 판매자의 배송비) */
export function sellerShipping({ defaults, sellers }, sellerId) {
  const seller = sellers.get(sellerId)
  return seller ? { ...defaults, fee: seller.fee, freeOver: seller.freeOver } : defaults
}
