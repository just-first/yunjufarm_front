import 'server-only'
import { randomUUID } from 'node:crypto'
import {
  CATEGORIES,
  DETAIL_IMAGE_SLOT,
  MAX_AMOUNT,
  MAX_OPTIONS,
  NOTE_MAX,
  PHOTO_SLOTS,
  STORAGE_TYPES,
  baseOfUnit,
  detailFields,
  legalFields,
  missingLegal,
  unitBases,
} from '@/app/seller/productForm.js'
import { inheritedValues } from '@/data/sellerProfile.js'
import { MODEL_ID, PROMPT_VERSION, checkCopy, cleanCopy, copySource, warningMessage } from '@/lib/ai/productCopy.js'
import { farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { findBannedWords } from './bannedWords.js'
import { getSellerAccount } from './sellerAccount.js'
import { isProductImageUrl } from './productImages.js'
import { optionName } from './productView.js'
import { recipeKeyOf, reviewRecipes, saveRecipes } from './recipes.js'

// 생산자 센터(/seller)에서 올린 상품을 Supabase에 저장합니다.
//   public.products · public.product_options · public.product_facts (0003_catalog.sql)
//   public.product_images — 상품 사진 (Storage product-images 버킷의 공개 주소)
//   public.product_copy — 손님에게 보일 소개 문구. AI(/api/products/copy)가 쓰고 생산자가 고친 것
//   public.recipes — '이렇게 드세요' 레시피. AI(/api/products/recipes)가 쓰고 생산자가 고친 것 (원물 기준, recipes.js)
//
// 상품 상세 페이지와 상추봇은 여기 저장된 값만 씁니다. 상추봇은 매 질문마다 다시 읽으므로 올리자마자 답할 수 있습니다.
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
const MAX_SHELF_DAYS = 3650
const LIMITS = { name: 40, harvest_note: 300, seller_note: 800, fact: 500 }
// 이 상태의 주문이 아닌 게 남아 있으면 '진행 중'으로 봅니다. (0016 purge_retired_options와 같은 기준)
const DONE_ORDER = ['delivered', 'confirmed', 'cancelled']

const clean = (value, max) => String(value ?? '').trim().slice(0, max)

const toInt = (value) => {
  const n = Number(String(value ?? '').replace(/[^0-9]/g, ''))
  return Number.isFinite(n) ? Math.floor(n) : NaN
}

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
 * "앱에선 통과했는데 DB가 거절"하는 일이 없게 합니다.
 * 판매자 정보(생산자·원산지·소재지)는 저장할 때 facts에 채워 넣으므로 facts만 봅니다.
 *
 * @returns {string[]} 비어 있는 항목 이름
 */
export function missingRequiredFacts(product, facts) {
  const missing = []
  if (!facts.origin) missing.push('원산지')
  if (!facts.producer) missing.push('생산자/제조원')
  if (!facts.net_weight) missing.push('내용량')

  if (product.category === 'base') {
    if (!facts.food_type) missing.push('식품의 유형')
    if (!facts.item_report_no) missing.push('품목보고번호')
    if (!facts.ingredients) missing.push('원재료명 및 함량')
    if (!facts.consume_by_rule) missing.push('소비기한')
    if (!facts.producer_address) missing.push('제조원 소재지')
  } else if (!facts.storage_type) {
    missing.push('보관방법')
  }

  if (facts.is_imported && facts.import_declared !== true) missing.push('수입신고 필함 여부')
  return missing
}

// 사진은 자리(slot)마다 한 장(판매하려면 1장 이상). 우리 버킷 주소만 받고, PHOTO_SLOTS 순서(대표 사진 먼저)로 정렬합니다.
// 긴 상세 이미지(detail)는 갤러리 뒤에 둡니다.
const IMAGE_SLOTS = [...PHOTO_SLOTS, { slot: DETAIL_IMAGE_SLOT, label: '상세 이미지' }]

function toImages(productId, list, name) {
  const bySlot = new Map()
  for (const item of Array.isArray(list) ? list : []) {
    if (IMAGE_SLOTS.some((p) => p.slot === item?.slot) && isProductImageUrl(item?.url) && !bySlot.has(item.slot)) {
      bySlot.set(item.slot, item.url)
    }
  }
  return IMAGE_SLOTS.filter((p) => bySlot.has(p.slot)).map((p, i) => ({
    product_id: productId,
    url: bySlot.get(p.slot),
    slot: p.slot,
    alt: `${name} ${p.label}`,
    sort_order: i,
  }))
}

/**
 * 판매 단위 목록을 검사해 product_options 행으로 바꿉니다. 맨 앞 단위가 대표(상품 목록에 보이는 가격·단위)입니다.
 * id는 고칠 때 기존 단위를 알아보는 데만 씁니다(editSellerProduct가 이 상품의 것인지 다시 확인).
 */
function toOptions(list, category, productId) {
  if (!Array.isArray(list) || !list.length) return { error: '판매 단위를 하나 이상 적어 주세요.' }
  if (list.length > MAX_OPTIONS) return { error: `판매 단위는 ${MAX_OPTIONS}개까지 넣을 수 있어요.` }

  const units = unitBases(category).flatMap((b) => b.units)
  const rows = []
  for (const [i, o] of list.entries()) {
    const amount = Number(o?.amount)
    const unit = String(o?.unit ?? '')
    const price = toInt(o?.price)
    const stock = o?.stock === undefined || o?.stock === '' ? 0 : toInt(o.stock)
    const n = i + 1
    if (!/^\d+(\.\d{1,3})?$/.test(String(o?.amount ?? '').trim()) || !(amount > 0 && amount <= MAX_AMOUNT)) {
      return { error: `${n}번째 단위의 양을 숫자로 적어 주세요. (예: 5, 7.5)` }
    }
    if (!units.includes(unit)) return { error: `${n}번째 단위를 목록에서 골라 주세요.` }
    if (!(price > 0 && price <= MAX_PRICE)) return { error: `${n}번째 단위의 가격은 1원 이상 1,000만 원 이하로 적어 주세요.` }
    if (!(stock >= 0 && stock <= MAX_STOCK)) return { error: `${n}번째 단위의 수량은 0~${MAX_STOCK}개로 적어 주세요.` }
    const note = clean(o?.note, NOTE_MAX) || null
    rows.push({
      id: typeof o?.id === 'string' ? o.id : null,
      product_id: productId,
      // 같은 5kg라도 8~10과·11~13과처럼 구성이 다르면 다른 단위입니다. 이름에 구성을 붙여 주문 기록에도 남깁니다.
      label: optionName({ amount, unit, note }),
      amount,
      amount_unit: unit,
      note,
      price,
      stock,
      sort_order: i,
      is_active: true,
    })
  }

  if (new Set(rows.map((r) => baseOfUnit(r.amount_unit))).size > 1) {
    return { error: '한 상품은 무게·개수·용량 중 한 가지로만 팔 수 있어요. 섞어 팔려면 상품을 따로 올려 주세요.' }
  }
  const labels = rows.map((r) => r.label)
  if (new Set(labels).size !== labels.length) return { error: '같은 판매 단위가 두 번 들어 있어요. 구성을 다르게 적거나 한 줄을 빼 주세요.' }
  return { rows }
}

/**
 * 폼 입력을 검사해 DB에 넣을 행들로 나눕니다.
 *
 * 화면에서 이미 검사하지만 API는 누구나 부를 수 있으므로 서버에서 다시 검사합니다.
 * 판매자 공통 정보(생산자·원산지·소재지·연락처)는 클라이언트 값을 믿지 않고 DB 판매자 정보로 채웁니다.
 * body.copy가 있으면(AI가 채우고 생산자가 확인한 문구) product_copy 한 행도 만듭니다.
 *
 * @param {object} body 상품 폼
 * @param {Awaited<ReturnType<typeof getSellerAccount>>} account 농가·판매자 정보
 * @param {{id?: string}} [options] 고칠 때는 기존 상품 id
 * @returns {{error: string} | {product: object, options: object[], facts: object, images: object[], copy: object | null}}
 */
export function toRows(body, account, { id = randomUUID() } = {}) {
  const name = clean(body?.name, LIMITS.name)
  const { category } = body ?? {}
  const publish = body?.publish !== false

  if (!name) return { error: '상품 이름을 적어 주세요.' }
  if (!CATEGORIES.some((c) => c.value === category)) return { error: '상품 종류를 골라 주세요.' }
  const parsed = toOptions(body?.options, category, id)
  if (parsed.error) return parsed
  const options = parsed.rows
  const [main] = options
  const stock = options.reduce((sum, o) => sum + o.stock, 0)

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

  // 상세 페이지용 선택 항목 (재배 방식·드시는 기간·보관 온도·등급·인증)
  const details = Object.fromEntries(
    detailFields(category)
      .map((f) => [f.key, clean(body?.details?.[f.key], LIMITS.fact)])
      .filter(([, value]) => value),
  )
  if (details.shelf_life_days !== undefined) {
    const days = toInt(details.shelf_life_days)
    if (!(days > 0 && days <= MAX_SHELF_DAYS)) return { error: '드시면 좋은 기간은 1~3650일 사이 숫자로 적어 주세요.' }
    details.shelf_life_days = days
  }

  const images = toImages(id, body?.images, name)

  const missingForm = missingLegal(category, legal)
  if (publish && missingForm.length) {
    return { error: `판매를 시작하려면 다음 항목을 채워 주세요: ${missingForm.join(', ')}` }
  }
  // 긴 상세 이미지는 목록 썸네일로 못 쓰니 갤러리 사진이 1장은 있어야 합니다.
  if (publish && !images.some((i) => i.slot !== DETAIL_IMAGE_SLOT)) {
    return { error: '판매를 시작하려면 상품 사진을 1장 이상 넣어 주세요.' }
  }

  const now = new Date().toISOString()
  const copy = body?.copy ? cleanCopy(body.copy, category, name) : null

  const product = {
    id,
    slug: id.slice(0, 8),
    seller_id: account.farmer.sellerId,
    farmer_id: account.farmer.uuid,
    category,
    name,
    // 대표 단위(맨 앞)의 가격·이름. 상품 목록 카드와 상추봇 추천의 예산 계산이 씁니다.
    price: main.price,
    unit: main.label,
    produce_item: copy?.produce_item ?? null, // 시세 비교(market_prices)에 쓰는 원물 이름
    stock, // 단위 수량의 합. DB 트리거(sync_product_stock)도 같은 값으로 맞춥니다
    status: publish ? (stock > 0 ? 'active' : 'soldout') : 'draft',
    updated_at: now,
  }

  const facts = {
    ...emptyFacts(id),
    ...inheritedValues(account.profile, account.farmer),
    ...legal,
    ...details,
    // 법정 '내용량' = 판매 단위들. 폼에서 따로 묻지 않습니다.
    net_weight: options.map((o) => o.label).join(' / '),
    quantity: options.filter((o) => o.note).map((o) => `${o.label} ${o.note}`).join(' / ') || null,
    harvest_note: clean(body?.harvest_note, LIMITS.harvest_note) || null,
    seller_note: clean(body?.seller_note, LIMITS.seller_note) || null,
    season: copy?.season || null, // AI가 채운 제철. 상추봇 추천이 제철 상품을 고를 때 씁니다
  }
  // 판매자 정보의 빈 칸은 ''로 오므로 NULL로 맞춥니다.
  for (const key of Object.keys(facts)) if (facts[key] === '') facts[key] = null

  if (publish) {
    const missing = missingRequiredFacts(product, facts)
    if (missing.length) return { error: `판매를 시작하려면 표시 의무 항목을 채워야 합니다: ${missing.join(', ')}` }
  }

  return { product, options, facts, images, copy: copy && copyRow(id, copy, body.copy, now) }
}

// 생산자가 화면에서 문구를 보고 저장하므로(검수 완료) 바로 published로 넣습니다.
// 로그인이 붙으면 approved_by에 생산자 auth.uid()를 넣으세요.
function copyRow(productId, copy, input, now) {
  const { produce_item: _produce, season: _season, ...texts } = copy
  return {
    product_id: productId,
    status: 'published',
    ...texts,
    source_hash: clean(input?.sourceHash, 64) || null,
    model: MODEL_ID,
    prompt_version: PROMPT_VERSION,
    author: input?.edited ? 'seller' : 'ai',
    generated_at: Date.parse(input?.generatedAt) ? new Date(input.generatedAt).toISOString() : now,
    approved_at: now,
  }
}

// 손님에게 보이는 글을 저장 전에 검사합니다.
//   상품 메모: 상품 페이지 '생산자가 전하는 말'에 그대로 나가므로 금지 표현이 있으면 막습니다.
//   소개 문구: 생산자가 고친 것도 다시 검사합니다. 금지 표현은 막고, 입력에 없는 숫자는 경고로 남깁니다.
async function reviewCopy(rows) {
  if (rows.facts.seller_note) {
    const banned = await findBannedWords({ seller_note: rows.facts.seller_note }, rows.facts)
    if (banned.length) {
      return `상품 메모에 쓸 수 없는 표현이 있어요: ${[...new Set(banned.map((b) => b.text))].join(', ')} (상품 페이지에 그대로 보여요)`
    }
  }
  if (!rows.copy) return null
  const problems = await checkCopy(rows.copy, copySource(rows.product, rows.facts), rows.facts)
  const banned = [...new Set(problems.filter((p) => p.type === 'banned').map((p) => p.text))]
  if (banned.length) return `소개 문구에 쓸 수 없는 표현이 있어요: ${banned.join(', ')}`
  rows.copy.warnings = problems.map((p) => ({ ...p, message: warningMessage(p) }))
  return null
}

// products 행에 options·facts·images·copy를 붙여 읽습니다.
// copy는 손님에게 보일 문구(product_copy)로, 게시본이 있으면 게시본을 붙입니다. 없으면 null.
const SELECT =
  '*, options:product_options(*), facts:product_facts(*), images:product_images(*), copies:product_copy(*)'

function shape({ copies, ...row }) {
  return {
    ...row,
    // 판매중단(is_active = false) 단위는 빼고, 주문이 끝나면 DB 트리거가 지웁니다.
    options: (row.options ?? []).filter((o) => o.is_active !== false).sort((a, b) => a.sort_order - b.sort_order),
    images: [...(row.images ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    facts: row.facts ?? emptyFacts(row.id),
    copy: copies?.find((c) => c.status === 'published') ?? copies?.[0] ?? null,
  }
}

async function getProduct(id) {
  const row = must(await db().from('products').select(SELECT).eq('id', id).maybeSingle())
  return row && shape(row)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// 손님에게 보여도 되는 판매자(seller_profiles.status = 'active'). 정지·반려된 판매자의 상품은
// 판매 중 상태여도 손님 화면·검색·상추봇에서 빠져야 합니다. (src/lib/admin/sellers.js의 정지)
async function activeSellerSet(sellerIds) {
  const ids = [...new Set(sellerIds)]
  if (!ids.length) return new Set()
  const rows = must(await db().from('seller_profiles').select('user_id').eq('status', 'active').in('user_id', ids))
  return new Set(rows.map((r) => r.user_id))
}

/**
 * 상품 하나. 상세 페이지 주소(/products/{slug})와 API(/api/products/{uuid}) 둘 다 받습니다.
 * @param {string} idOrSlug
 * @param {{publicOnly?: boolean}} [options] true면 손님에게 보이는 상품(active·soldout, 운영 중인 판매자)만
 */
export async function findSellerProduct(idOrSlug, { publicOnly = false } = {}) {
  let query = db().from('products').select(SELECT).eq(UUID.test(idOrSlug) ? 'id' : 'slug', idOrSlug)
  if (publicOnly) query = query.in('status', PUBLIC_STATUS)
  const row = must(await query.maybeSingle())
  if (row && publicOnly && !(await activeSellerSet([row.seller_id])).has(row.seller_id)) return null
  return row && shape(row)
}

/**
 * 저장된 상품 목록. 최근에 올린 것이 앞이고, 각 상품에 options·facts·images·copy가 붙어 있습니다.
 *
 * @param {object} [filter]
 * @param {string | string[]} [filter.status] 지정하면 그 상태만 ('public'이면 active·soldout)
 * @param {number|string} [filter.farmerId] 지정하면 그 농가 것만 (화면 숫자 id 또는 uuid)
 * @param {string} [filter.sellerId] 지정하면 그 판매자의 모든 농가 것 (seller_profiles.user_id) —
 *   draft·hidden처럼 비공개 상태를 볼 때는 세션에서 구한 이 값으로 본인 상품만 보이게 해야 합니다.
 * @param {string[]} [filter.ids] 지정하면 그 상품(uuid)만 (찜 목록 등)
 * @param {string[]} [filter.slugs] 지정하면 그 상품(slug)만 (장바구니 등)
 * @param {number} [filter.limit]
 */
export async function listSellerProducts({ status, farmerId, sellerId, ids, slugs, limit } = {}) {
  const wanted = status === 'public' ? PUBLIC_STATUS : status ? [status].flat() : null
  let query = db().from('products').select(SELECT).order('created_at', { ascending: false })
  if (wanted) query = query.in('status', wanted)
  if (farmerId !== undefined) query = query.eq('farmer_id', UUID.test(String(farmerId)) ? farmerId : farmerUuid(farmerId))
  if (sellerId) query = query.eq('seller_id', sellerId)
  if (ids) query = query.in('id', ids.filter((id) => UUID.test(id)))
  if (slugs) query = query.in('slug', slugs)
  if (limit) query = query.limit(limit)
  const rows = must(await query)
  // 손님용 목록(판매자를 지정하지 않고 공개 상태만)이면 정지·반려된 판매자의 상품을 뺍니다.
  if (!sellerId && wanted?.every((s) => PUBLIC_STATUS.includes(s))) {
    const ok = await activeSellerSet(rows.map((r) => r.seller_id))
    return rows.filter((r) => ok.has(r.seller_id)).map(shape)
  }
  return rows.map(shape)
}

// 관리자가 숨긴 상품(0019 hidden_reason)을 생산자가 판매로 돌리려 할 때 보여 줄 말
const adminHiddenMessage = (product) =>
  `관리자가 숨긴 상품이라 판매로 바꿀 수 없어요. (사유: ${product.hidden_reason}) 관리자에게 문의해 주세요.`

// DB 트리거(products_publishable)가 거절한 이유를 고객용 문장 그대로 꺼냅니다.
const triggerMessage = (error) =>
  /표시 의무 항목/.test(error.message) ? error.message.replace(/^Supabase: /, '') : null

/**
 * @param {object} body
 * @param {Awaited<ReturnType<typeof getSellerAccount>>} account 세션으로 이미 확인된 본인 농가·판매자 정보
 *   (호출하는 라우트가 requireSellerAccount()로 구해서 넘깁니다). 상품의 farmer_id·seller_id는
 *   toRows()가 이 값에서 채우므로, 요청 본문의 farmerId는 소유권 결정에 쓰이지 않습니다.
 * @returns {Promise<{error: string} | {product: object}>}
 */
export async function addSellerProduct(body, account) {
  const rows = toRows(body, account)
  if (rows.error) return rows
  const copyError = await reviewCopy(rows)
  if (copyError) return { error: copyError }
  const recipes = await reviewRecipes(body, rows.facts, rows.copy?.dishes)
  if (recipes?.error) return recipes

  const { count } = await db().from('products').select('id', { count: 'exact', head: true })
  if (count >= MAX_PRODUCTS) {
    return { error: `상품은 ${MAX_PRODUCTS}개까지 올릴 수 있어요. 안 파는 상품을 지워 주세요.` }
  }

  // 판매 시작 검사 트리거는 product_facts가 있어야 통과하는데, facts는 products가 먼저 있어야
  // 넣을 수 있습니다. 그래서 작성 중(draft)으로 넣고 → 나머지를 넣고 → 상태를 바꿉니다.
  // 중간에 실패하면 상품을 지워(cascade) 반쪽짜리 상품이 남지 않게 합니다.
  const { status } = rows.product
  const now = rows.product.updated_at
  must(await db().from('products').insert({ ...rows.product, status: 'draft', created_at: now, price_updated_at: now }))
  try {
    await writeChildren(rows)
    must(await db().from('product_options').insert(rows.options.map((o) => ({ ...o, id: randomUUID() }))))
    if (status !== 'draft') must(await db().from('products').update({ status }).eq('id', rows.product.id))
    // 레시피는 상품 행이 아니라 원물에 붙어 cascade로 안 지워지므로, 상품이 다 저장된 뒤 마지막에 넣습니다.
    if (recipes) await saveRecipes(recipeKeyOf(rows.product), recipes)
  } catch (error) {
    await db().from('products').delete().eq('id', rows.product.id)
    const message = triggerMessage(error)
    if (message) return { error: message }
    throw error
  }

  return { product: await getProduct(rows.product.id) }
}

// facts·사진·문구를 상품에 맞춰 통째로 바꿉니다. (새로 올릴 때·고칠 때 같이 씀)
async function writeChildren(rows, { replace = false } = {}) {
  const id = rows.product.id
  must(await db().from('product_facts').upsert(rows.facts, { onConflict: 'product_id' }))
  if (replace) {
    must(await db().from('product_images').delete().eq('product_id', id))
    must(await db().from('product_copy').delete().eq('product_id', id))
  }
  if (rows.images.length) must(await db().from('product_images').insert(rows.images))
  if (rows.copy) must(await db().from('product_copy').insert(rows.copy))
}

/**
 * 저장한 상품을 통째로 고칩니다. (생산자 센터 '고치기') 본문은 addSellerProduct와 같습니다.
 *
 * 기준 규격(product_options 첫 줄)은 지우지 않고 고칩니다. 주문 기록이 옵션을 가리키기 때문입니다.
 * 바뀐 사진은 DB에서만 빠지고 Storage 파일은 남습니다. (주문 내역의 사진이 깨지지 않게)
 *
 * @returns {Promise<{error: string, status?: number} | {product: object}>}
 */
export async function editSellerProduct(id, body) {
  const current = await getProduct(id)
  if (!current) return { error: '상품을 찾을 수 없습니다.', status: 404 }
  const account = await getSellerAccount(current.farmer_id)
  if (!account) return { error: '농가 정보를 찾을 수 없습니다.', status: 404 }

  const rows = toRows(body, account, { id })
  if (rows.error) return rows
  const copyError = await reviewCopy(rows)
  if (copyError) return { error: copyError }
  const recipes = await reviewRecipes(body, rows.facts, rows.copy?.dishes)
  if (recipes?.error) return recipes

  const { seller_id: _seller, farmer_id: _farmer, slug: _slug, stock, status, ...fields } = rows.product
  if (current.hidden_reason && PUBLIC_STATUS.includes(status)) return { error: adminHiddenMessage(current) }
  const priceChanged = current.options.some((o) => !rows.options.some((r) => r.id === o.id && r.price === o.price))
  const patch = { ...fields, ...(priceChanged && { price_updated_at: fields.updated_at }) }
  let retired = 0
  try {
    // 작성 중으로 저장할 때만 먼저 숨깁니다. 판매 중인 상품은 중간에 실패해도 가게에서 사라지지 않게
    // 판매 단위·facts·사진·문구를 먼저 바꾸고, 상품 행(이름·가격·상태)은 마지막에 한 번에 바꿉니다.
    // 판매 시작 검사 트리거는 이 마지막 update에서 새 facts로 돕니다.
    if (status === 'draft') must(await db().from('products').update({ status: 'draft' }).eq('id', id))
    retired = await saveOptions(id, rows.options)
    await writeChildren(rows, { replace: true })
    must(await db().from('products').update({ ...patch, status, stock }).eq('id', id))
    if (recipes) await saveRecipes(recipeKeyOf(rows.product), recipes)
  } catch (error) {
    const message = triggerMessage(error)
    if (message) return { error: message }
    throw error
  }

  return { product: await getProduct(id), retired }
}

// 진행 중인 주문(배송완료·구매확정·취소 전)이 걸린 단위 id
async function busyOptionIds(optionIds) {
  if (!optionIds.length) return new Set()
  const items = must(await db().from('order_items').select('option_id, order_id').in('option_id', optionIds))
  if (!items.length) return new Set()
  const open = must(
    await db()
      .from('orders')
      .select('id')
      .in('id', [...new Set(items.map((i) => i.order_id))])
      .not('status', 'in', `(${DONE_ORDER.join(',')})`),
  )
  const openIds = new Set(open.map((o) => o.id))
  return new Set(items.filter((i) => openIds.has(i.order_id)).map((i) => i.option_id))
}

/**
 * 고친 판매 단위를 반영합니다. 있던 단위는 고치고(주문 기록이 같은 id를 가리키게), 새 단위는 넣고,
 * 빠진 단위는 진행 중 주문이 있으면 판매중단(is_active = false, stock = 0), 없으면 지웁니다.
 * 판매중단 단위는 주문이 모두 끝나면 DB 트리거(orders_purge_retired_options)가 지웁니다.
 *
 * @returns {Promise<number>} 판매중단으로 남긴 단위 수
 */
// 판매중단 단위의 이름 뒤에 붙이는 표시. 같은 이름(5kg)을 새 단위로 다시 쓸 수 있게 비켜 둡니다.
// (product_options는 상품 안에서 이름이 겹치면 안 됩니다. 주문 기록은 따로 저장한 이름을 쓰므로 영향 없음)
const RETIRED_MARK = ' (판매중단 '

async function saveOptions(productId, options) {
  const existing = must(await db().from('product_options').select('id, label').eq('product_id', productId))
  const known = new Map(existing.map((o) => [o.id, o.label]))
  const keep = new Set(options.filter((o) => o.id && known.has(o.id)).map((o) => o.id))

  // 1) 빠진 단위부터 정리합니다. 진행 중 주문이 있으면 판매중단으로 두고 이름을 비켜 두고, 없으면 지웁니다.
  //    전에 판매중단으로 둔 단위도 여기 들어오며, 그사이 주문이 끝났으면 이번에 지워집니다.
  const removed = [...known.keys()].filter((oid) => !keep.has(oid))
  const busy = await busyOptionIds(removed)
  const free = removed.filter((oid) => !busy.has(oid))
  if (free.length) must(await db().from('product_options').delete().in('id', free))
  for (const oid of busy) {
    const label = known.get(oid)
    const retired = label.includes(RETIRED_MARK) ? label : `${label}${RETIRED_MARK}${oid.slice(0, 4)})`
    must(await db().from('product_options').update({ is_active: false, stock: 0, label: retired }).eq('id', oid))
  }

  // 2) 남길 단위의 이름을 잠시 임시 이름으로 바꿉니다. 5kg↔10kg처럼 서로 이름을 맞바꿔도 겹치지 않게요.
  for (const oid of keep) must(await db().from('product_options').update({ label: `__${oid}` }).eq('id', oid))

  // 3) 최종 값으로 고치고, 새 단위를 넣습니다.
  for (const { id, ...option } of options) {
    if (id && keep.has(id)) must(await db().from('product_options').update(option).eq('id', id))
    else must(await db().from('product_options').insert({ ...option, id: randomUUID() }))
  }
  return busy.size
}

/**
 * 재고·가격·상태만 고칩니다. 품절 처리(stock: 0)가 가장 흔한 수정이라 따로 둡니다.
 *
 * stock을 0으로 바꾸면 status도 soldout이 되고, 다시 채우면 active로 돌아옵니다.
 * 기준 규격(product_options)도 같은 값으로 맞춥니다. 판매 상태로 바꿀 때의 표시 항목 검사는
 * DB 트리거가 하고, 앱도 같은 기준으로 먼저 검사해 쉬운 말로 알려줍니다.
 *
 * 관리자가 숨긴 상품(hidden_reason이 있음)은 생산자가 판매로 되돌릴 수 없습니다. 관리자 화면은 admin: true로 부릅니다.
 *
 * @param {{admin?: boolean}} [options]
 * @returns {Promise<{error: string, status?: number} | {product: object}>}
 */
export async function updateSellerProduct(id, body, { admin = false } = {}) {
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
  if (!admin && current.hidden_reason && PUBLIC_STATUS.includes(status)) return { error: adminHiddenMessage(current) }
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
  // 수량은 판매 중인 모든 단위에(품절 처리), 가격은 대표 단위에만 반영합니다.
  if (patch.stock !== undefined) {
    must(await db().from('product_options').update({ stock: patch.stock }).eq('product_id', id).eq('is_active', true))
  }
  if (patch.price !== undefined && current.options[0]) {
    must(await db().from('product_options').update({ price: patch.price }).eq('id', current.options[0].id))
  }

  return { product: await getProduct(id) }
}

/**
 * 상품을 지웁니다. 주문 기록이 있는 상품은 지우지 않고 숨깁니다(status hidden).
 * 지우면 후기(reviews)가 함께 지워지고, 주문 내역에서 상품 링크가 끊기기 때문입니다.
 *
 * @returns {Promise<'deleted' | 'hidden' | null>} 없는 상품이면 null
 */
export async function removeSellerProduct(id) {
  const { count } = await db().from('order_items').select('id', { count: 'exact', head: true }).eq('product_id', id)
  if (count > 0) {
    const rows = must(await db().from('products').update({ status: 'hidden' }).eq('id', id).select('id'))
    return rows.length ? 'hidden' : null
  }
  // options·facts·images·copy는 DB가 함께 지웁니다 (on delete cascade)
  const rows = must(await db().from('products').delete().eq('id', id).select('id'))
  return rows.length ? 'deleted' : null
}
