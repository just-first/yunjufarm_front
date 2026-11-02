import 'server-only'
import { cache } from 'react'
import { db, must } from '@/lib/db/supabase.js'
import { getLatestMarketPrices } from '@/lib/prices/market.js'
import { toPage, toProduct } from './productView.js'
import { recipeTitlesFor } from './recipes.js'
import { getSellerAccount } from './sellerAccount.js'
import { findSellerProduct, listSellerProducts } from './sellerProducts.js'

// 상품 상세 페이지(/products/{slug})에 넣을 값을 DB에서만 만듭니다.
// 생산자가 저장하지 않은 칸은 null·빈 배열로 두고, 화면은 그런 칸을 아예 그리지 않습니다. (예시 문구·'입력 예정' 없음)
//
// 화면(ProductDetailView)이 원래 src/data 예시 상품 모양(product + detail)으로 만들어져 있어 같은 모양으로 맞춥니다.

const RELATED_COUNT = 4

// 행 → 화면 값 바꾸기는 미리보기(생산자 센터)와 같이 쓰려고 productView.js에 있습니다.
export { toProduct }

async function reviewsOf(productId) {
  return must(
    await db()
      .from('reviews')
      .select('id, rating, body, images, created_at, seller_reply')
      .eq('product_id', productId)
      .eq('status', 'visible')
      .order('created_at', { ascending: false })
      .limit(20),
  )
}

// 시세 비교(KAMIS 소매가). 원물이 정해진 상품만, 자료가 없으면 null
async function marketOf(produceItem) {
  if (!produceItem) return null
  const [latest] = await getLatestMarketPrices([produceItem]).catch(() => [])
  return latest ?? null
}

/**
 * 상세 페이지에 필요한 값을 한 번에 읽습니다. 페이지 제목(generateMetadata)과 본문이 같은 요청에서
 * 함께 부르므로 cache()로 묶어 DB를 한 번만 읽습니다.
 *
 * @param {string} slug products.slug (또는 uuid)
 * @returns {Promise<null | {product, detail, farmer, seller, market, reviews, related}>} 손님에게 안 보이는 상품(작성 중·숨김)이면 null
 */
export const getProductPage = cache(async (slug) => {
  const row = await findSellerProduct(slug, { publicOnly: true })
  if (!row) return null

  const [account, reviews, others, recipeTitles, market] = await Promise.all([
    getSellerAccount(row.farmer_id),
    reviewsOf(row.id),
    listSellerProducts({ status: 'active', limit: RELATED_COUNT + 1 }),
    recipeTitlesFor(row),
    marketOf(row.produce_item),
  ])
  return toPage(row, {
    account,
    recipeTitles,
    reviews,
    market,
    related: others.filter((p) => p.id !== row.id).slice(0, RELATED_COUNT).map(toProduct),
  })
})
