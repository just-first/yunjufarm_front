import 'server-only'
import { PHOTO_LABELS, perUnitPrice } from '@/app/seller/productForm.js'
import { farmerNo } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { recipeTitlesFor } from './recipes.js'
import { getSellerAccount } from './sellerAccount.js'
import { findSellerProduct, listSellerProducts } from './sellerProducts.js'

// 상품 상세 페이지(/products/{slug})에 넣을 값을 DB에서만 만듭니다.
// 생산자가 저장하지 않은 칸은 null·빈 배열로 두고, 화면은 그런 칸을 아예 그리지 않습니다. (예시 문구·'입력 예정' 없음)
//
// 화면(ProductDetailView)이 원래 src/data 예시 상품 모양(product + detail)으로 만들어져 있어 같은 모양으로 맞춥니다.

const RELATED_COUNT = 4

/** products 행(options·facts·images·copy 포함) → 카드·상세 화면용 product */
function toProduct(row) {
  const f = row.facts ?? {}
  return {
    id: row.slug,
    category: row.category,
    name: row.name,
    unit: row.unit,
    price: row.price,
    image: row.images[0]?.url ?? null,
    gallery: row.images.map((i) => ({ src: i.url, label: PHOTO_LABELS[i.slot] ?? '' })),
    origin: f.origin ?? null,
    season: f.season ?? null,
    options: row.options.length ? row.options.map((o) => o.label) : [row.unit],
    summary: row.copy?.summary || null,
    description: row.copy?.description ?? [],
    storage: row.copy?.storage_tip || null,
    tags: row.copy?.tags ?? [],
    stamp: '생산자 직접 등록',
    fromDb: true,
  }
}

function toDetail(row) {
  const f = row.facts ?? {}
  return {
    priceUpdatedAt: row.price_updated_at?.slice(0, 10) ?? null,
    stock: row.status === 'soldout' ? 0 : row.stock,
    maxQty: row.max_per_order ?? null,
    optionPrices: Object.fromEntries(row.options.map((o) => [o.label, o.price])),
    // 단위별 구성·kg당 가격·남은 수량 (판매중단 단위는 shape()에서 이미 빠짐)
    optionInfo: Object.fromEntries(
      row.options.map((o) => [
        o.label,
        { note: o.note, stock: o.stock, perUnit: perUnitPrice({ amount: o.amount, unit: o.amount_unit, price: o.price }) },
      ]),
    ),
    harvest: f.harvest_note,
    taste: row.copy?.taste || null,
    cultivation: f.cultivation,
    storageType: f.storage_type,
    storageTemp: f.storage_temp,
    shelfLifeDays: f.shelf_life_days,
    consumeBy: f.consume_by_rule,
    dishes: row.copy?.dishes ?? [],
    grade: f.grade,
    certification: f.certification,
    packaging: f.packaging,
    quantity: f.quantity,
    composition: f.composition,
    netWeight: f.net_weight,
    producer: f.producer,
    producerAddress: f.producer_address,
    consumerPhone: f.consumer_phone,
    isImported: f.is_imported,
    productionYear: f.production_year,
    foodType: f.food_type,
    itemReportNo: f.item_report_no,
    ingredients: f.ingredients,
    safetyNotice: f.safety_notice,
  }
}

async function farmerOf(farmerId) {
  const row = must(
    await db().from('farmers').select('id, name, region, years, image_url, quote, story').eq('id', farmerId).maybeSingle(),
  )
  if (!row) return null
  return {
    id: farmerNo(row.id) ?? row.id,
    name: row.name,
    region: row.region,
    years: row.years,
    image: row.image_url,
    quote: row.quote,
    story: row.story?.length ? row.story : null,
  }
}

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

/**
 * @param {string} slug products.slug (또는 uuid)
 * @returns {Promise<null | {product, detail, farmer, seller, reviews, related}>} 손님에게 안 보이는 상품(작성 중·숨김)이면 null
 */
export async function getProductPage(slug) {
  const row = await findSellerProduct(slug, { publicOnly: true })
  if (!row) return null

  const [account, farmer, reviews, others, dishes] = await Promise.all([
    getSellerAccount(row.farmer_id),
    farmerOf(row.farmer_id),
    reviewsOf(row.id),
    listSellerProducts({ status: 'active', limit: RELATED_COUNT + 1 }),
    recipeTitlesFor(row),
  ])

  return {
    product: toProduct(row),
    // dishes: 누르면 레시피가 열리는 요리 이름 (상품 소개 + 같은 원물로 저장된 레시피)
    detail: { ...toDetail(row), dishes },
    farmer,
    seller: account?.profile ?? null,
    reviews,
    related: others.filter((p) => p.id !== row.id).slice(0, RELATED_COUNT).map(toProduct),
  }
}
