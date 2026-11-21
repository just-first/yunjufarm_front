import 'server-only'
import { farmerNo, farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { toProduct } from './productPage.js'
import { averageRating } from './rating.js'
import { listSellerProducts } from './sellerProducts.js'

// 손님 화면(메인·상품 목록·검색·농가 상점)이 쓰는 상품·농가 목록입니다. 모두 DB 값만 씁니다.
//   상품: 판매 중·품절(active·soldout) / 농가: 승인된(active) 판매자의 농가
//
// 서버 키(service role)로 읽어 RLS를 거치지 않으므로, 정지된 판매자의 상품·농가는 여기서 직접 뺍니다.
// (RLS 정책 "게시 상품 공개"와 같은 기준)

const FARMER_COLUMNS = 'id, seller_id, name, region, years, image_url, quote, story, created_at'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const toFarmer = (row) => ({
  // 화면 주소(/people/1)용 숫자. 고정 uuid가 아닌 새 농가는 uuid 그대로 씁니다.
  id: farmerNo(row.id) ?? row.id,
  uuid: row.id,
  name: row.name,
  region: row.region,
  years: row.years,
  image: row.image_url,
  quote: row.quote,
  story: row.story ?? [],
})

/** 승인된 판매자의 농가. 먼저 등록한 농가가 앞입니다. */
export async function listFarmers() {
  const rows = must(await db().from('farmers').select(FARMER_COLUMNS).order('created_at', { ascending: true }))
  if (!rows.length) return []
  const active = must(
    await db()
      .from('seller_profiles')
      .select('user_id')
      .eq('status', 'active')
      .in('user_id', [...new Set(rows.map((r) => r.seller_id))]),
  )
  const ok = new Set(active.map((a) => a.user_id))
  return rows.filter((r) => ok.has(r.seller_id)).map(toFarmer)
}

/**
 * 손님에게 보이는 상품 카드 목록. 최근에 올린 것이 앞입니다.
 * 카드 모양은 상품 상세와 같은 toProduct()에 품절 여부·생산자(farmer: {id, name})를 붙인 것입니다.
 * @param {{ids?: string[], slugs?: string[], stats?: boolean}} [filter] ids·slugs를 지정하면 그 상품만 (찜 목록·장바구니)
 *   stats: true면 정렬용 숫자(stats: {sold, reviews, rating, repurchase})를 붙입니다. (상품 목록 화면)
 */
export async function listStoreProducts({ ids, slugs, stats = false } = {}) {
  const [rows, farmers] = await Promise.all([listSellerProducts({ status: 'public', ids, slugs }), listFarmers()])
  const byUuid = new Map(farmers.map((f) => [f.uuid, f]))
  const shown = rows.filter((r) => byUuid.has(r.farmer_id))
  // 정렬용 숫자를 못 읽어도 목록은 보여 줍니다. (모두 0으로 보고 최신순과 같게 정렬)
  const counts = stats
    ? await productStats(shown.map((r) => r.id)).catch((error) => {
        console.error('[storefront] 판매·후기 수를 읽지 못했습니다', error.message)
        return new Map()
      })
    : null
  return shown.map((r) => {
    const farmer = byUuid.get(r.farmer_id)
    const product = { ...toProduct(r), soldOut: r.status === 'soldout', farmer: { id: farmer.id, name: farmer.name } }
    return counts ? { ...product, stats: counts.get(r.id) ?? EMPTY_STATS } : product
  })
}

// 팔린 것으로 세는 주문 상태 (결제 대기·취소·환불 요청·분쟁은 빼기)
const SOLD_STATUSES = ['paid', 'preparing', 'shipping', 'delivered', 'confirmed']
const EMPTY_STATS = { sold: 0, reviews: 0, rating: 0, repurchase: 0 }
const PAGE = 1000

// Supabase는 한 번에 1000줄까지 주므로 끝까지 나눠 읽습니다.
async function readAll(build) {
  const out = []
  for (let from = 0; ; from += PAGE) {
    const rows = must(await build().range(from, from + PAGE - 1))
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

/**
 * 상품 목록 정렬용 숫자 (상품 uuid → stats)
 *   sold: 팔린 수량 합계 / reviews: 공개 후기 수 / rating: 평균 별점(소수 첫째 자리)
 *   repurchase: 서로 다른 주문에서 2번 이상 산 손님 수
 */
async function productStats(productIds) {
  const out = new Map()
  if (!productIds.length) return out
  const [reviews, items] = await Promise.all([
    readAll(() => db().from('reviews').select('product_id, rating').eq('status', 'visible').in('product_id', productIds).order('id')),
    readAll(() =>
      db()
        .from('order_items')
        .select('product_id, qty, order:orders!inner(status, group:order_groups(id, buyer_id))')
        .in('product_id', productIds)
        .in('order.status', SOLD_STATUSES)
        .order('id'),
    ),
  ])
  const get = (id) => {
    if (!out.has(id)) out.set(id, { ...EMPTY_STATS, ratingSum: 0, buyers: new Map() })
    return out.get(id)
  }
  for (const r of reviews) {
    const s = get(r.product_id)
    s.reviews += 1
    s.ratingSum += r.rating
  }
  for (const it of items) {
    const s = get(it.product_id)
    s.sold += it.qty
    const buyer = it.order?.group?.buyer_id
    if (!buyer) continue
    if (!s.buyers.has(buyer)) s.buyers.set(buyer, new Set())
    s.buyers.get(buyer).add(it.order.group.id)
  }
  for (const [id, s] of out) {
    out.set(id, {
      sold: s.sold,
      reviews: s.reviews,
      rating: averageRating(s.ratingSum, s.reviews),
      repurchase: [...s.buyers.values()].filter((orders) => orders.size >= 2).length,
    })
  }
  return out
}

/**
 * 손님에게 소개할 농가: 판매 중·품절 상품이 하나라도 있는 농가만. (상품 없는 개발용 농가·입점 준비 중인 농가는 빼기)
 * @param {Awaited<ReturnType<typeof listStoreProducts>>} [products] 이미 읽은 상품 목록이 있으면 넘겨 DB를 한 번 덜 읽습니다
 */
export async function listShowcaseFarmers(products) {
  const [farmers, list] = await Promise.all([listFarmers(), products ?? listStoreProducts()])
  const selling = new Set(list.map((p) => p.farmer.id))
  return farmers.filter((f) => selling.has(f.id))
}

/** 농가 상점(/people/[id]) — 농가와 그 농가의 상품. 없거나 승인되지 않은 농가면 null */
export async function getFarmerStore(id) {
  const uuid = UUID.test(String(id)) ? String(id) : /^\d+$/.test(String(id)) ? farmerUuid(id) : null
  if (!uuid) return null
  const farmer = (await listFarmers()).find((f) => f.uuid === uuid)
  if (!farmer) return null
  const products = (await listStoreProducts()).filter((p) => p.farmer.id === farmer.id)
  return { farmer, products }
}

/** 메인 '오늘의 추천 레시피'용: 완성 사진이 있는 게시 레시피 */
export async function listRecipesWithPhoto() {
  return must(
    await db()
      .from('recipes')
      .select('produce_item, title, image_url')
      .eq('published', true)
      .not('image_url', 'is', null)
      .limit(50),
  )
}
