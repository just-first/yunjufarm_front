import 'server-only'
import { randomUUID } from 'node:crypto'
import { CATEGORIES, STORAGE_TYPES, UNITS, legalFields, missingLegal } from '@/app/seller/productForm.js'
import { farmers } from '@/data/farmers.js'
import { inheritedValues, sellerProfile } from '@/data/sellerProfile.js'
import { farmerNo, farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'

// 생산자 센터(/seller)에서 올린 상품을 Supabase에 저장합니다.
//   public.products · public.product_options · public.product_facts (0003_catalog.sql)
//
// 상추봇은 매 질문마다 여기를 읽어 답변 근거에 넣으므로, 올리자마자 바로 답할 수 있습니다.
// (모델을 다시 학습시키는 게 아니라 최신 상품 정보를 프롬프트에 넣는 방식입니다)
//
// src/data의 기본 상품은 아직 DB에 없고 코드에 있습니다. 나중에 그 상품도 DB로 옮기면
// 상추봇(knowledge.js)이 같은 상품을 두 번 보지 않게 src/data 쪽을 빼야 합니다.

// product_status enum. 손님·상추봇에게 보이는 상태는 active·soldout입니다.
export const PRODUCT_STATUS = ['draft', 'active', 'hidden', 'soldout']
const PUBLIC_STATUS = ['active', 'soldout']

// product_facts 컬럼 목록 (product_id·updated_at 제외). 이 밖의 키는 저장하지 않습니다.
const FACT_COLUMNS = [
  'origin', 'producer', 'producer_address', 'net_weight', 'quantity', 'safety_notice',
  'consumer_phone', 'is_imported', 'import_declared',
  'food_type', 'item_report_no', 'manufactured_on', 'consume_by_rule', 'ingredients', 'nutrition', 'gmo',
  'production_year', 'grade', 'season', 'harvest_note', 'cultivation', 'composition',
  'storage_type', 'storage_temp', 'shelf_life_days', 'certification', 'packaging',
  'seller_note', 'extra',
]

// 한 사람이 끝없이 올려 파일과 프롬프트가 불어나는 걸 막는 상한입니다.
const MAX_PRODUCTS = 300
const MAX_PRICE = 10_000_000
const MAX_STOCK = 9999
const LIMITS = { name: 40, harvest_note: 300, seller_note: 500, fact: 500 }

const clean = (value, max) => String(value ?? '').trim().slice(0, max)

const toInt = (value) => {
  const n = Number(String(value ?? '').replace(/[^0-9]/g, ''))
  return Number.isFinite(n) ? Math.floor(n) : NaN
}

// 생산자 로그인이 붙기 전까지 /seller 화면과 같이 첫 번째 농가로 봅니다.
// 로그인이 생기면 요청 본문 대신 세션에서 seller_id·farmer_id를 꺼내세요.
// id는 화면의 숫자 id(1)와 DB의 uuid 둘 다 받습니다.
const farmerById = (id) =>
  farmers.find((f) => String(f.id) === String(farmerNo(id) ?? id)) ?? farmers[0]

// 비어 있는 컬럼은 null로 둡니다. DB에서도 빈 문자열이 아니라 NULL이어야
// missing_required_facts()의 "is null" 검사가 맞게 동작합니다.
function emptyFacts(productId) {
  const row = Object.fromEntries(FACT_COLUMNS.map((c) => [c, null]))
  return { product_id: productId, ...row, is_imported: false, extra: {} }
}

/**
 * DB 함수 public.missing_required_facts()와 같은 검사입니다.
 *
 * 판매 시작(active·soldout) 때 DB 트리거가 막는 항목을 미리 알려줘서,
 * Supabase로 옮긴 뒤에도 "앱에선 통과했는데 DB가 거절"하는 일이 없게 합니다.
 * 상품에 비어 있으면 농가·판매자 설정 값으로 채워지는 것도 SQL과 같습니다.
 *
 * @returns {string[]} 비어 있는 항목 이름
 */
export function missingRequiredFacts(product, facts) {
  const farmer = farmerById(product.farmer_id)
  const missing = []
  if (!(facts.origin ?? farmer?.region)) missing.push('원산지')
  if (!(facts.producer ?? farmer?.name ?? sellerProfile.shopName)) missing.push('생산자/제조원')
  if (!facts.net_weight) missing.push('내용량')

  if (product.category === 'base') {
    if (!facts.food_type) missing.push('식품의 유형')
    if (!facts.item_report_no) missing.push('품목보고번호')
    if (!facts.ingredients) missing.push('원재료명 및 함량')
    if (!facts.consume_by_rule) missing.push('소비기한')
    if (!(facts.producer_address ?? sellerProfile.address)) missing.push('제조원 소재지')
  } else if (!facts.storage_type) {
    missing.push('보관방법')
  }

  if (facts.is_imported && facts.import_declared !== true) missing.push('수입신고 필함 여부')
  return missing
}

/**
 * 폼 입력을 검사해 products · product_options · product_facts 세 행으로 나눕니다.
 *
 * 화면에서 이미 검사하지만 API는 누구나 부를 수 있으므로 서버에서 다시 검사합니다.
 * 판매자 공통 정보(생산자·원산지·소재지·연락처)는 클라이언트 값을 믿지 않고 서버가 채웁니다.
 *
 * @returns {{error: string} | {product: object, option: object, facts: object}}
 */
export function toRows(body) {
  const name = clean(body?.name, LIMITS.name)
  const price = toInt(body?.price)
  const stock = body?.stock === undefined ? 10 : toInt(body.stock)
  const { unit, category } = body ?? {}
  const publish = body?.publish !== false

  if (!name) return { error: '상품 이름을 적어 주세요.' }
  if (!(price > 0 && price <= MAX_PRICE)) return { error: '가격은 1원 이상 1,000만 원 이하로 적어 주세요.' }
  if (!UNITS.includes(unit)) return { error: `한 상자 무게는 ${UNITS.join(', ')} 중에서 골라 주세요.` }
  if (!CATEGORIES.some((c) => c.value === category)) return { error: '상품 종류를 골라 주세요.' }
  if (!(stock >= 0 && stock <= MAX_STOCK)) return { error: `재고는 0~${MAX_STOCK}개로 적어 주세요.` }

  // 상품 종류별로 폼에 있는 항목만 받습니다. 키 이름이 곧 product_facts 컬럼 이름입니다.
  const legal = Object.fromEntries(
    legalFields(category)
      .map((f) => [f.key, clean(body?.legal?.[f.key], LIMITS.fact)])
      .filter(([, value]) => value),
  )
  // storage_type은 DB enum이라 목록 밖의 값은 insert 자체가 실패합니다.
  if (legal.storage_type && !STORAGE_TYPES.includes(legal.storage_type)) {
    return { error: `보관 방법은 ${STORAGE_TYPES.join(', ')} 중에서 골라 주세요.` }
  }

  const missingForm = missingLegal(category, legal)
  if (publish && missingForm.length) {
    return { error: `판매를 시작하려면 다음 항목을 채워 주세요: ${missingForm.join(', ')}` }
  }

  const farmer = farmerById(body?.farmerId)
  const now = new Date().toISOString()
  const id = randomUUID()

  const product = {
    id,
    slug: id.slice(0, 8),
    seller_id: null, // 저장할 때 농가의 seller_id로 채웁니다 (addSellerProduct)
    farmer_id: farmerUuid(farmer.id),
    category,
    name,
    price,
    unit,
    price_updated_at: now,
    stock: publish ? stock : 0,
    status: publish ? (stock > 0 ? 'active' : 'soldout') : 'draft',
    created_at: now,
    updated_at: now,
  }

  // 지금 폼은 규격을 하나만 받으므로 기준 규격 한 줄만 만듭니다.
  const option = { id: randomUUID(), product_id: id, label: unit, price, stock: product.stock, sort_order: 0 }

  const facts = {
    ...emptyFacts(id),
    ...inheritedValues(sellerProfile, farmer),
    ...legal,
    net_weight: unit, // 법정 '내용량' = 한 상자 무게. 폼에서 따로 묻지 않습니다.
    harvest_note: clean(body?.harvest_note, LIMITS.harvest_note) || null,
    seller_note: clean(body?.seller_note, LIMITS.seller_note) || null,
  }

  if (publish) {
    const missing = missingRequiredFacts(product, facts)
    if (missing.length) return { error: `판매를 시작하려면 표시 의무 항목을 채워야 합니다: ${missing.join(', ')}` }
  }

  return { product, option, facts }
}

// products 행에 options(product_options 배열)·facts(product_facts 한 행)를 붙여 읽습니다.
const SELECT = '*, options:product_options(*), facts:product_facts(*)'

function shape(row) {
  return {
    ...row,
    options: [...(row.options ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    facts: row.facts ?? emptyFacts(row.id),
  }
}

async function getProduct(id) {
  const row = must(await db().from('products').select(SELECT).eq('id', id).maybeSingle())
  return row && shape(row)
}

/**
 * 저장된 상품 목록. 최근에 올린 것이 앞이고, 각 상품에 options·facts가 붙어 있습니다.
 *
 * @param {object} [filter]
 * @param {string | string[]} [filter.status] 지정하면 그 상태만 ('public'이면 active·soldout)
 * @param {number|string} [filter.farmerId] 지정하면 그 농가 것만 (화면 숫자 id 또는 uuid)
 * @param {string} [filter.sellerId] 지정하면 그 판매자(auth.users.id) 소유 상품만 —
 *   draft·hidden처럼 비공개 상태를 볼 때는 이 필터로 본인 상품만 보이게 해야 합니다
 *   (/api/products의 비공개 조회 분기가 이 값을 세션에서 구해 넘깁니다).
 */
export async function listSellerProducts({ status, farmerId, sellerId } = {}) {
  const wanted = status === 'public' ? PUBLIC_STATUS : status ? [status].flat() : null
  let query = db().from('products').select(SELECT).order('created_at', { ascending: false })
  if (wanted) query = query.in('status', wanted)
  if (farmerId !== undefined) query = query.eq('farmer_id', farmerNo(farmerId) ? farmerId : farmerUuid(farmerId))
  if (sellerId !== undefined) query = query.eq('seller_id', sellerId)
  return must(await query).map(shape)
}

// DB 트리거(products_publishable)가 거절한 이유를 고객용 문장 그대로 꺼냅니다.
const triggerMessage = (error) =>
  /표시 의무 항목/.test(error.message) ? error.message.replace(/^Supabase: /, '') : null

/**
 * @param {object} body
 * @param {{ sellerId: string, farmerId: string }} owner 세션으로 이미 확인된 값
 *   (호출하는 라우트가 requireSellerWithFarmer()로 구해서 넘깁니다). 요청 본문의
 *   farmerId는 소유권 결정에 쓰지 않습니다 — 클라이언트가 보낸 값을 신뢰하지 않습니다.
 * @returns {Promise<{error: string} | {product: object}>}
 */
export async function addSellerProduct(body, owner) {
  const rows = toRows(body)
  if (rows.error) return rows

  const { count } = await db().from('products').select('id', { count: 'exact', head: true })
  if (count >= MAX_PRODUCTS) {
    return { error: `상품은 ${MAX_PRODUCTS}개까지 올릴 수 있어요. 안 파는 상품을 지워 주세요.` }
  }

  // 판매 시작 검사 트리거는 product_facts가 있어야 통과하는데, facts는 products가 먼저 있어야
  // 넣을 수 있습니다. 그래서 작성 중(draft)으로 넣고 → facts·옵션을 넣고 → 상태를 바꿉니다.
  // 중간에 실패하면 상품을 지워(cascade) 반쪽짜리 상품이 남지 않게 합니다.
  // farmer_id·seller_id는 toRows()가 요청 본문으로 계산한 값을 쓰지 않고, 호출한 라우트가
  // 세션으로 이미 확인한 owner 값으로 덮어씁니다 — 상품의 소유권은 항상 서버가 정합니다.
  const { status } = rows.product
  const product = { ...rows.product, farmer_id: owner.farmerId, seller_id: owner.sellerId, status: 'draft' }
  must(await db().from('products').insert(product))
  try {
    must(await db().from('product_facts').insert(rows.facts))
    must(await db().from('product_options').insert(rows.option))
    if (status !== 'draft') must(await db().from('products').update({ status }).eq('id', product.id))
  } catch (error) {
    await db().from('products').delete().eq('id', product.id)
    const message = triggerMessage(error)
    if (message) return { error: message }
    throw error
  }

  return { product: await getProduct(product.id) }
}

/**
 * 재고·가격·상태만 고칩니다. 품절 처리(stock: 0)가 가장 흔한 수정이라 이것부터 열어 둡니다.
 *
 * stock을 0으로 바꾸면 status도 soldout이 되고, 다시 채우면 active로 돌아옵니다.
 * 기준 규격(product_options)도 같은 값으로 맞춥니다. 판매 상태로 바꿀 때의 표시 항목 검사는
 * DB 트리거가 하고, 앱도 같은 기준으로 먼저 검사해 쉬운 말로 알려줍니다.
 *
 * @returns {Promise<{error: string, status?: number} | {product: object}>}
 */
export async function updateSellerProduct(id, body) {
  const patch = {}
  if (body?.stock !== undefined) {
    const stock = toInt(body.stock)
    if (!(stock >= 0 && stock <= MAX_STOCK)) return { error: `재고는 0~${MAX_STOCK}개로 적어 주세요.` }
    patch.stock = stock
  }
  if (body?.price !== undefined) {
    const price = toInt(body.price)
    if (!(price > 0 && price <= MAX_PRICE)) return { error: '가격은 1원 이상 1,000만 원 이하로 적어 주세요.' }
    patch.price = price
  }
  if (body?.status !== undefined) {
    if (!PRODUCT_STATUS.includes(body.status)) return { error: `status는 ${PRODUCT_STATUS.join(', ')} 중 하나입니다.` }
    patch.status = body.status
  }
  if (!Object.keys(patch).length) return { error: '바꿀 항목(stock, price, status)이 없습니다.' }

  const current = await getProduct(id)
  if (!current) return { error: '상품을 찾을 수 없습니다.', status: 404 }

  const now = new Date().toISOString()
  const next = { ...patch, updated_at: now }
  if (patch.price !== undefined && patch.price !== current.price) next.price_updated_at = now
  // 작성 중·숨김 상품은 재고를 바꿔도 상태를 건드리지 않습니다.
  if (patch.stock !== undefined && patch.status === undefined && PUBLIC_STATUS.includes(current.status)) {
    next.status = patch.stock === 0 ? 'soldout' : 'active'
  }

  const status = next.status ?? current.status
  if (PUBLIC_STATUS.includes(status) && !PUBLIC_STATUS.includes(current.status)) {
    const missing = missingRequiredFacts({ ...current, ...next }, current.facts)
    if (missing.length) return { error: `판매를 시작하려면 표시 의무 항목을 채워야 합니다: ${missing.join(', ')}` }
  }

  const { error } = await db().from('products').update(next).eq('id', id)
  if (error) {
    const message = triggerMessage(error)
    if (message) return { error: message }
    must({ error })
  }
  must(
    await db()
      .from('product_options')
      .update({ price: next.price ?? current.price, stock: next.stock ?? current.stock })
      .eq('product_id', id)
      .eq('label', current.unit),
  )

  return { product: await getProduct(id) }
}

/** @returns {Promise<boolean>} 지웠으면 true. options·facts는 DB가 함께 지웁니다 (on delete cascade) */
export async function removeSellerProduct(id) {
  const rows = must(await db().from('products').delete().eq('id', id).select('id'))
  return rows.length > 0
}
