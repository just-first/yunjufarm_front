import 'server-only'
import { cache } from 'react'
import { getLatestMarketPrices } from '@/lib/prices/market.js'
import { SHOW_MARKET_PRICE } from '@/lib/prices/visibility.js'
import { listProductReviews, productReviewStats } from '@/lib/shop/reviews.js'
import { getSellerShipping, sellerShipping } from '@/lib/shop/shippingRules.js'
import { getProductBrix } from './brix.js'
import { toPage, toProduct } from './productView.js'
import { recipeCardsFor } from './recipes.js'
import { getSellerAccount } from './sellerAccount.js'
import { findSellerProduct, listSellerProducts } from './sellerProducts.js'

// 상품 상세 페이지(/products/{slug})에 넣을 값을 DB에서만 만듭니다.
// 생산자가 저장하지 않은 칸은 null·빈 배열로 두고, 화면은 그런 칸을 아예 그리지 않습니다. (예시 문구·'입력 예정' 없음)
//
// 화면(ProductDetailView)이 원래 src/data 예시 상품 모양(product + detail)으로 만들어져 있어 같은 모양으로 맞춥니다.

const RELATED_COUNT = 4

// 행 → 화면 값 바꾸기는 미리보기(생산자 센터)와 같이 쓰려고 productView.js에 있습니다.
export { toProduct }

// 시세 비교(KAMIS 소매가). 원물이 정해진 상품만, 자료가 없거나 손님 화면에서 꺼 두었으면 null
async function marketOf(produceItem) {
  if (!SHOW_MARKET_PRICE || !produceItem) return null
  const [latest] = await getLatestMarketPrices([produceItem]).catch(() => [])
  return latest ?? null
}

/**
 * 상세 페이지에 필요한 값을 한 번에 읽습니다. 페이지 제목(generateMetadata)과 본문이 같은 요청에서
 * 함께 부르므로 cache()로 묶어 DB를 한 번만 읽습니다.
 *
 * @param {string} slug products.slug (또는 uuid)
 * @returns {Promise<null | {product, detail, farmer, seller, market, reviews, reviewStats, related, shipping, brix}>} 손님에게 안 보이는 상품(작성 중·숨김)이면 null
 */
export const getProductPage = cache(async (slug) => {
  const row = await findSellerProduct(slug, { publicOnly: true })
  if (!row) return null

  const [account, reviews, reviewStats, others, recipeCards, market, shipping, brix] = await Promise.all([
    getSellerAccount(row.farmer_id),
    listProductReviews(row.id),
    // 화면에 그리는 후기는 최근 50개까지라, 전체 수·평균은 따로 셉니다. (상품 카드와 같은 숫자)
    productReviewStats(row.id),
    listSellerProducts({ status: 'active', limit: RELATED_COUNT + 1 }),
    recipeCardsFor(row),
    marketOf(row.produce_item),
    // 발송 일정은 관리자 설정, 배송비는 이 상품 판매자의 설정
    getSellerShipping([row.seller_id]).then((s) => sellerShipping(s, row.seller_id)),
    // 당도 성적서. 없거나 표 준비 전·오류면 null이라 화면에 아무것도 안 그립니다. (src/lib/catalog/brix.js)
    getProductBrix(row.id),
  ])
  const page = toPage(row, {
    account,
    recipeCards,
    reviews,
    market,
    related: others.filter((p) => p.id !== row.id).slice(0, RELATED_COUNT).map(toProduct),
  })
  return { ...page, shipping, reviewStats, brix }
})
