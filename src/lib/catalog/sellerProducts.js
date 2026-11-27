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
  kindExtra,
  legalFields,
  missingKindFields,
  missingLegal,
  toKind,
  toProductionYear,
  toPriceBasis,
  toTaxType,
  unitBases,
} from '@/app/seller/productForm.js'
import { inheritedValues } from '@/data/sellerProfile.js'
import { MODEL_ID, PROMPT_VERSION, checkCopy, cleanCopy, copySource, warningMessage } from '@/lib/ai/productCopy.js'
import { guessSeason } from '@/lib/ai/seasonGuess.js'
import { farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { findBannedWords } from './bannedWords.js'
import { parseWholeNumber } from './numberText.js'
import { getSellerAccount } from './sellerAccount.js'
import { isProductImageUrl } from './productImages.js'
import { optionName } from './productView.js'
import { recipeKeyOf, recipePayload, reviewRecipes, saveRecipes } from './recipes.js'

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

const clean = (value, max) => String(value ?? '').trim().slice(0, max)

// '15,000원'·'1만5천원'은 읽고, '-5'·'1,200.5'·설명 문구처럼 알아볼 수 없는 값은 NaN으로 막습니다. (numberText.js)
const toInt = (value) => parseWholeNumber(value)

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

  // 농산물 종류(과일·채소·곡류)·품종·당도·도정일과 사진·글 블록은 extra에 둡니다. 블록 사진도 우리 버킷 주소만 받습니다.
  const kindValues = { ...body, category, name, kind: category === 'produce' ? toKind(body?.kind) : '' }
  const extra = kindExtra(kindValues)
  if (extra.blocks) {
    extra.blocks = extra.blocks.map((b) => ({ ...b, image: isProductImageUrl(b.image) ? b.image : '' })).filter((b) => b.image || b.text)
    if (!extra.blocks.length) delete extra.blocks
  }
  if (baseOfUnit(main.amount_unit) === 'weight' && toPriceBasis(body?.price_basis) !== 'kg') extra.price_basis = toPriceBasis(body.price_basis)

  const missingForm = [...missingLegal(category, legal), ...missingKindFields(kindValues)]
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
    // 부가세 구분. 폼이 보낸 때만 넣어 엑셀·옛 화면처럼 안 보낸 저장이 지정된 값을 지우지 않게 합니다.
    ...(body && 'tax_type' in body && { tax_type: toTaxType(body.tax_type) }),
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
    // 곡류 생산연도 (양곡 표시 항목)
    production_year: toProductionYear(kindValues),
    // 단위당 가격 기준(kg당·100g당, 기본 kg이면 비움)·종류·품종·당도·도정일·사진 글 블록
    extra,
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
  const blockTexts = Object.fromEntries((rows.facts.extra?.blocks ?? []).flatMap((b, i) => [[`block_${i}`, `${b.title} ${b.text}`]]))
  if (Object.keys(blockTexts).length) {
    const banned = await findBannedWords(blockTexts, rows.facts)
    if (banned.length) {
      return `사진·글 칸에 쓸 수 없는 표현이 있어요: ${[...new Set(banned.map((b) => b.text))].join(', ')} (상품 페이지에 그대로 보여요)`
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
// 생산자 센터·관리용. 숨긴 이유(hidden_reason)·문구 생성 기록까지 모두 읽습니다.
const SELECT =
  '*, options:product_options(*), facts:product_facts(*), images:product_images(*), copies:product_copy(*)'

// 손님용(상품 화면·목록·장바구니·찜·문의·상추봇, 공개 GET /api/products). 그대로 응답에 나가는 곳도 있어
// 화면이 쓰는 칸만 고릅니다. 숨긴 이유·승인한 사람·AI 생성 기록 같은 내부 값은 읽지 않습니다.
// 화면(productView.js·storefront.js·cartProducts.js·recommend.js·상추봇 documents.js/knowledge.js)에서
// 새 칸을 쓰려면 여기에도 더해 주세요.
const PUBLIC_SELECT = [
  'id, slug, seller_id, farmer_id, category, name, price, unit, price_updated_at, stock, status, produce_item, max_per_order',
  'options:product_options(id, label, price, stock, sort_order, amount, amount_unit, note, is_active)',
  `facts:product_facts(${FACT_COLUMNS.join(', ')})`,
  'images:product_images(url, slot, sort_order)',
  'copies:product_copy(status, summary, description, taste, storage_tip, dishes, tags, seo_description)',
].join(', ')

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
// 상품 slug는 uuid 앞 8자리나 시드의 영문 이름(pear 등)입니다.
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/i

/** 상품 주소에 쓸 수 있는 slug 모양인지 (장바구니 ids 검사용) */
export const isSlug = (value) => typeof value === 'string' && SLUG.test(value)
/** 농가 id: 화면 숫자 id(1~) 또는 uuid */
export const isFarmerId = (value) => /^\d{1,12}$/.test(String(value)) || UUID.test(String(value))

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
  let query = db()
    .from('products')
    .select(publicOnly ? PUBLIC_SELECT : SELECT)
    .eq(UUID.test(idOrSlug) ? 'id' : 'slug', idOrSlug)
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
  // 판매자를 지정하지 않고 공개 상태만 보면 손님용 목록입니다.
  const forCustomers = !sellerId && Boolean(wanted?.every((s) => PUBLIC_STATUS.includes(s)))
  let query = db()
    .from('products')
    .select(forCustomers ? PUBLIC_SELECT : SELECT)
    .order('created_at', { ascending: false })
  if (wanted) query = query.in('status', wanted)
  if (farmerId !== undefined) {
    // 숫자·uuid가 아니면 DB가 uuid 변환에 실패해 500이 났습니다. 그런 농가는 없으니 빈 목록입니다.
    if (!isFarmerId(farmerId)) return []
    query = query.eq('farmer_id', UUID.test(String(farmerId)) ? farmerId : farmerUuid(farmerId))
  }
  if (sellerId) query = query.eq('seller_id', sellerId)
  if (ids) query = query.in('id', ids.filter((id) => UUID.test(id)))
  // 쉼표·따옴표·괄호가 든 값은 PostgREST in() 필터 문법을 깨므로 slug 모양만 넘깁니다.
  if (slugs) query = query.in('slug', slugs.filter(isSlug))
  if (limit) query = query.limit(limit)
  const rows = must(await query)
  // 손님용 목록이면 정지·반려된 판매자의 상품을 뺍니다.
  if (forCustomers) {
    const ok = await activeSellerSet(rows.map((r) => r.seller_id))
    return rows.filter((r) => ok.has(r.seller_id)).map(shape)
  }
  return rows.map(shape)
}

// 관리자가 숨긴 상품(0019 hidden_reason)을 생산자가 판매로 돌리려 할 때 보여 줄 말
const adminHiddenMessage = (product) =>
  `관리자가 숨긴 상품이라 판매로 바꿀 수 없어요. (사유: ${product.hidden_reason}) 관리자에게 문의해 주세요.`

// DB 트리거(products_publishable)·edit_seller_product가 거절한 이유를 고객용 문장 그대로 꺼냅니다.
const triggerMessage = (error) =>
  /표시 의무 항목|관리자가 숨긴 상품/.test(error.message) ? error.message.replace(/^Supabase: /, '') : null

/**
 * @param {object} body
 * @param {Awaited<ReturnType<typeof getSellerAccount>>} account 세션으로 이미 확인된 본인 농가·판매자 정보
 *   (호출하는 라우트가 requireSellerAccount()로 구해서 넘깁니다). 상품의 farmer_id·seller_id는
 *   toRows()가 이 값에서 채우므로, 요청 본문의 farmerId는 소유권 결정에 쓰이지 않습니다.
 * @returns {Promise<{error: string} | {product: object}>}
 */
// 제철이 비어 있으면 AI로 채웁니다. 가공식품(base)은 제철이 없어 건너뜁니다. 실패해도 저장은 그대로 진행합니다.
async function fillSeason(rows) {
  if (rows.product.category === 'base' || rows.facts.season) return
  const season = await guessSeason({ name: rows.product.name, produceItem: rows.product.produce_item, origin: rows.facts.origin })
  if (season) rows.facts.season = season
}

export async function addSellerProduct(body, account) {
  const rows = toRows(body, account)
  if (rows.error) return rows
  await fillSeason(rows)
  const copyError = await reviewCopy(rows)
  if (copyError) return { error: copyError }
  const recipes = await reviewRecipes(body, rows.facts, rows.copy?.dishes)
  if (recipes?.error) return recipes

  // 판매자 한 명당 상한입니다. (전체 상품 수로 세면 다른 판매자 때문에 못 올리게 됩니다)
  const { count, error: countError } = await db()
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', rows.product.seller_id)
  must({ error: countError })
  if (count >= MAX_PRODUCTS) {
    return { error: `상품은 ${MAX_PRODUCTS}개까지 올릴 수 있어요. 안 파는 상품을 지워 주세요.` }
  }

  // 판매 시작 검사 트리거는 product_facts가 있어야 통과하는데, facts는 products가 먼저 있어야
  // 넣을 수 있습니다. 그래서 작성 중(draft)으로 넣고 → 나머지를 넣고 → 상태를 바꿉니다.
  // 중간에 실패하면 상품을 지워(cascade) 반쪽짜리 상품이 남지 않게 합니다.
  const { status } = rows.product
  const now = rows.product.updated_at
  // 미지정(null)은 넣지 않습니다. 0033(tax_type 칸)을 적용하기 전 DB에서도 상품 등록이 되게 합니다.
  const { tax_type: taxType, ...product } = rows.product
  must(
    await db()
      .from('products')
      .insert({ ...product, ...(taxType && { tax_type: taxType }), status: 'draft', created_at: now, price_updated_at: now }),
  )
  try {
    await writeChildren(rows)
    must(await db().from('product_options').insert(rows.options.map((o) => ({ ...o, id: randomUUID() }))))
    if (status !== 'draft') must(await db().from('products').update({ status }).eq('id', rows.product.id))
    // 레시피는 상품 행이 아니라 원물에 붙어 cascade로 안 지워지므로, 상품이 다 저장된 뒤 마지막에 넣습니다.
    if (recipes) await saveRecipes(recipeKeyOf(rows.product), recipes, rows.product.seller_id)
  } catch (error) {
    await db().from('products').delete().eq('id', rows.product.id)
    const message = triggerMessage(error)
    if (message) return { error: message }
    throw error
  }

  return { product: await getProduct(rows.product.id) }
}

// 새 상품의 facts·사진·문구를 넣습니다. (고칠 때는 DB 함수 edit_seller_product가 한 번에 바꿉니다)
async function writeChildren(rows) {
  must(await db().from('product_facts').upsert(rows.facts, { onConflict: 'product_id' }))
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
  await fillSeason(rows)
  const copyError = await reviewCopy(rows)
  if (copyError) return { error: copyError }
  const recipes = await reviewRecipes(body, rows.facts, rows.copy?.dishes)
  if (recipes?.error) return recipes

  const { seller_id: _seller, farmer_id: _farmer, slug: _slug, stock, status, tax_type: taxType, ...fields } = rows.product
  // 저장된 상품에 tax_type 칸이 있을 때(0033 적용 뒤)만 고칩니다. 칸이 없는 DB에 쓰면 저장 전체가 실패합니다.
  if (taxType !== undefined && 'tax_type' in current) fields.tax_type = taxType
  if (current.hidden_reason && PUBLIC_STATUS.includes(status)) return { error: adminHiddenMessage(current) }
  const priceChanged = current.options.some((o) => !rows.options.some((r) => r.id === o.id && r.price === o.price))
  const patch = { ...fields, ...(priceChanged && { price_updated_at: fields.updated_at }) }
  let retired = 0
  try {
    // 판매 단위·facts·사진·문구·상품 행·레시피를 DB 함수 하나(한 트랜잭션)로 바꿉니다. 중간에 실패하면 전부 되돌아갑니다.
    // 위의 숨김 검사는 쉬운 안내용이고, 그사이 관리자가 숨겼는지는 DB 함수가 상품을 잠근 뒤 다시 봅니다. (0027)
    // 빠진 단위는 진행 중 주문이 있으면 판매중단으로 남기고(이름 뒤에 ' (판매중단 …)'), 없으면 지웁니다.
    // 판매중단 단위는 주문이 모두 끝나면 DB 트리거(orders_purge_retired_options)가 지웁니다. (0026)
    retired = must(
      await db().rpc('edit_seller_product', {
        p_id: id,
        p_product: { ...patch, status, stock },
        p_options: rows.options.map(({ product_id: _product, ...o }) => o),
        p_facts: rows.facts,
        p_images: rows.images,
        p_copy: rows.copy,
        p_recipes: recipes ? recipePayload(recipes) : null,
      }),
    )
  } catch (error) {
    const message = triggerMessage(error)
    if (message) return { error: message }
    throw error
  }

  return { product: await getProduct(id), retired }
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
  // stocks: 단위마다 수량을 따로 바꿀 때 { 단위 id: 수량 } ('다시 팔기'). stock(모든 단위를 같은 값으로)과는 함께 못 씁니다.
  let stocks = null
  if (body?.stocks !== undefined) {
    if (patch.stock !== undefined) return { error: 'stock과 stocks는 함께 보낼 수 없습니다.' }
    if (!body.stocks || typeof body.stocks !== 'object' || Array.isArray(body.stocks)) {
      return { error: 'stocks는 { 단위 id: 수량 } 형식입니다.' }
    }
    stocks = Object.entries(body.stocks).map(([optionId, value]) => [optionId, toInt(value)])
    if (!stocks.length) return { error: '바꿀 단위가 없습니다.' }
    if (stocks.some(([, s]) => !(s >= 0 && s <= MAX_STOCK))) return { error: `재고는 0~${MAX_STOCK}개로 적어 주세요.` }
  }
  if (!Object.keys(patch).length && !stocks) return { error: '바꿀 항목(stock, stocks, price, status)이 없습니다.' }

  const current = await getProduct(id)
  if (!current) return { error: '상품을 찾을 수 없습니다.', status: 404 }
  if (stocks && stocks.some(([optionId]) => !current.options.some((o) => o.id === optionId))) {
    return { error: '없어진 단위가 있어요. 화면을 새로고침한 뒤 다시 해 주세요.' }
  }

  const now = new Date().toISOString()
  const next = { ...patch, updated_at: now }
  if (patch.price !== undefined && patch.price !== current.price) next.price_updated_at = now
  // 작성 중·숨김 상품은 재고를 바꿔도 상태를 건드리지 않습니다.
  if (patch.stock !== undefined && patch.status === undefined && PUBLIC_STATUS.includes(current.status)) {
    next.status = patch.stock === 0 ? 'soldout' : 'active'
  }
  // 단위별 수량도 합계로 판매 중·품절을 정합니다. (DB 트리거 sync_product_stock도 같은 기준)
  if (stocks && patch.status === undefined && PUBLIC_STATUS.includes(current.status)) {
    const changed = new Map(stocks)
    const total = current.options.reduce((sum, o) => sum + (changed.get(o.id) ?? o.stock ?? 0), 0)
    next.status = total === 0 ? 'soldout' : 'active'
  }

  const status = next.status ?? current.status
  if (!admin && current.hidden_reason && PUBLIC_STATUS.includes(status)) return { error: adminHiddenMessage(current) }
  if (PUBLIC_STATUS.includes(status) && !PUBLIC_STATUS.includes(current.status)) {
    const missing = missingRequiredFacts({ ...current, ...next }, current.facts)
    if (missing.length) return { error: `판매를 시작하려면 표시 의무 항목을 채워야 합니다: ${missing.join(', ')}` }
  }

  let query = db().from('products').update(next).eq('id', id)
  // 위 검사 뒤에 관리자가 숨겼을 수 있으므로, 판매로 바꿀 때는 '숨김 사유 없음'을 조건으로 겁니다.
  // (서버 키는 숨김 잠금 트리거를 통과합니다)
  const guarded = !admin && PUBLIC_STATUS.includes(status)
  if (guarded) query = query.is('hidden_reason', null)
  const { data: updated, error } = await query.select('id')
  if (error) {
    const message = triggerMessage(error)
    if (message) return { error: message }
    must({ error })
  }
  if (guarded && !updated.length) {
    const latest = await getProduct(id)
    if (!latest) return { error: '상품을 찾을 수 없습니다.', status: 404 }
    return { error: adminHiddenMessage(latest) }
  }
  // 수량은 판매 중인 모든 단위에(품절 처리), 가격은 대표 단위에만 반영합니다.
  if (patch.stock !== undefined) {
    must(await db().from('product_options').update({ stock: patch.stock }).eq('product_id', id).eq('is_active', true))
  }
  if (stocks) {
    const results = await Promise.all(
      stocks.map(([optionId, stock]) =>
        db().from('product_options').update({ stock }).eq('id', optionId).eq('product_id', id).eq('is_active', true),
      ),
    )
    results.forEach(must)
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
  // 주문 수를 못 읽었는데 지워 버리면 주문 내역·후기가 끊기므로, 읽기에 실패하면 지우지 않고 오류로 멈춥니다.
  const orders = await db().from('order_items').select('id', { count: 'exact', head: true }).eq('product_id', id)
  must(orders)
  if (orders.count == null) throw new Error('주문 기록을 확인하지 못해 상품을 지우지 않았어요. 잠시 뒤 다시 해 주세요.')
  const { count } = orders
  if (count > 0) {
    const rows = must(await db().from('products').update({ status: 'hidden' }).eq('id', id).select('id'))
    return rows.length ? 'hidden' : null
  }
  // options·facts·images·copy는 DB가 함께 지웁니다 (on delete cascade)
  const rows = must(await db().from('products').delete().eq('id', id).select('id'))
  return rows.length ? 'deleted' : null
}
