import { DETAIL_IMAGE_SLOT, PHOTO_LABELS, optionLabel, perUnitPrice } from '@/app/seller/productForm.js'

// 상품 행 → 상품 상세 화면(ProductDetailView) 값. 서버(productPage.js)와 생산자 센터 미리보기(seller/productPreview.js)가
// 같이 씁니다. 그래야 미리보기와 실제 상품 페이지가 어긋나지 않습니다. 브라우저에서도 돌므로 서버 전용 모듈은 가져오지 않습니다.
//
// 화면이 원래 src/data 예시 상품 모양(product + detail)으로 만들어져 있어 같은 모양으로 맞춥니다.

const MAX_DISHES = 8

/** 판매 단위 이름. 같은 5kg라도 구성(8~10과)이 다르면 다른 단위라 이름에 붙입니다. (주문 기록에도 남는 이름) */
export const optionName = ({ amount, unit, note }) =>
  note ? `${optionLabel({ amount, unit })} (${note})` : optionLabel({ amount, unit })

/** products 행(options·facts·images·copy 포함) → 카드·상세 화면용 product. 메인·상품 목록(storefront.js)도 씁니다 */
export function toProduct(row) {
  const f = row.facts ?? {}
  const gallery = row.images.filter((i) => i.slot !== DETAIL_IMAGE_SLOT)
  return {
    id: row.slug,
    category: row.category,
    name: row.name,
    unit: row.unit,
    price: row.price,
    image: gallery[0]?.url ?? null,
    gallery: gallery.map((i) => ({ src: i.url, label: PHOTO_LABELS[i.slot] ?? '' })),
    // 상품 설명 맨 위에 통으로 보이는 긴 상세 이미지
    detailImage: row.images.find((i) => i.slot === DETAIL_IMAGE_SLOT)?.url ?? null,
    origin: f.origin ?? null,
    season: f.season ?? null,
    options: row.options.length ? row.options.map((o) => o.label) : [row.unit],
    summary: row.copy?.summary || null,
    description: row.copy?.description ?? [],
    storage: row.copy?.storage_tip || null,
    tags: row.copy?.tags ?? [],
    // 생산자 메모(손님께 알려줄 점 포함). 저장할 때 금지 표현 검사를 거칩니다.
    sellerNote: f.seller_note || null,
    seoDescription: row.copy?.seo_description || null,
    produceItem: row.produce_item ?? null,
    // 농산물 안의 종류(과일·채소·곡류). 생산자가 고른 값. 없으면 목록 필터가 원물로 짐작합니다(marketItems.inCategory)
    kind: row.category === 'produce' ? (f.extra?.kind ?? null) : null,
    // 사진 위 도장(stamp)은 예시 상품용입니다. DB에 저장된 값이 아니라서 DB 상품에는 달지 않습니다.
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
        { note: o.note, stock: o.stock, perUnit: perUnitPrice({ amount: o.amount, unit: o.amount_unit, price: o.price, basis: f.extra?.price_basis }) },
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
    // 종류별 표시: 품종(곡류·과일), 당도(과일, 브릭스), 도정일(쌀)
    variety: f.extra?.variety ?? null,
    brix: f.extra?.brix ?? null,
    milledOn: f.extra?.milled_on ?? null,
    // 소개 글 아래 사진·글 블록 [{ image, title, text }]
    blocks: f.extra?.blocks ?? [],
    foodType: f.food_type,
    itemReportNo: f.item_report_no,
    ingredients: f.ingredients,
    safetyNotice: f.safety_notice,
    // 가공식품 고시 항목 (제조연월일·영양성분·유전자변형)
    manufacturedOn: f.manufactured_on,
    nutrition: f.nutrition ?? null,
    gmo: f.gmo,
  }
}

/**
 * 상품 상세 화면의 props 전부. ProductDetailView에 그대로 펼쳐 넘깁니다.
 * @param {object} row 상품 행
 * @param {object} extra
 * @param {{farmer: object, profile: object} | null} extra.account 농가·판매자 정보 (getSellerAccount 결과 모양)
 * @param {object[]} [extra.recipeCards] 저장된 레시피 카드 (recipeCardsFor). 이 요리만 누를 수 있습니다
 */
export function toPage(row, { account, recipeCards = [], reviews = [], related = [], market = null }) {
  const farmer = account?.farmer
  return {
    product: toProduct(row),
    // dishes: 상품 소개의 요리 + 같은 원물로 저장된 레시피의 요리. recipeCards: 그중 저장된 레시피가 있어 누를 수 있는 요리
    detail: {
      ...toDetail(row),
      dishes: [...new Set([...(row.copy?.dishes ?? []), ...recipeCards.map((r) => r.title)])].slice(0, MAX_DISHES),
      recipeCards,
    },
    // 농가 이야기 (생산자 센터 > 판매자 정보 > 농가 소개)
    farmer: farmer && { ...farmer, story: farmer.story?.length ? farmer.story : null },
    seller: account?.profile ?? null,
    market,
    reviews,
    related,
  }
}
