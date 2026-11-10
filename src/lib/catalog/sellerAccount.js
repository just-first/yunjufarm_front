import 'server-only'
import { normalizeBizNumber } from '@/lib/biz/businessNumber.js'
import { farmerNo, farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'
import { findBannedWords } from './bannedWords.js'
import { isProductImageUrl } from './productImages.js'

// 생산자 센터가 쓰는 농가·판매자 정보입니다. public.farmers · public.seller_profiles
//
// 생산자 센터(화면·API)는 getSellerAccountFor(로그인한 판매자 id)로 본인 농가만 찾습니다.
// getSellerAccount(farmerId)는 소유자 확인 없이 아무 농가나 읽으므로 손님용 화면(상품 상세)에만 씁니다.
export const DEFAULT_FARMER = 1

// 화면(camelCase) ↔ DB 컬럼. 화면 키는 src/data/sellerProfile.js의 INHERITED_FIELDS가 읽는 이름과 같습니다.
const PROFILE_COLUMNS = {
  shopName: 'shop_name',
  ceo: 'ceo',
  bizNumber: 'biz_number',
  mailOrderNumber: 'mail_order_number',
  address: 'address',
  contactPhone: 'contact_phone',
  contactEmail: 'contact_email',
}
const REQUIRED = { shopName: '상호', ceo: '대표자', bizNumber: '사업자등록번호', address: '사업장 소재지', contactPhone: '소비자상담 전화' }
// 판매자마다 정하는 배송비. 장바구니·상품 상세가 읽습니다. (lib/shop/shippingRules.js)
const SHIPPING_COLUMNS = 'shipping_fee, free_shipping_over'
export const MAX_SHIPPING_FEE = 50_000
export const MAX_FREE_SHIPPING_OVER = 1_000_000
const FARMER_COLUMNS = 'id, seller_id, name, region, years, image_url, quote, story'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// 화면 숫자 id(1)와 DB uuid 둘 다 받습니다.
const toUuid = (id) => (UUID.test(String(id)) ? String(id) : farmerUuid(id))

const pick = (row, columns) => Object.fromEntries(Object.entries(columns).map(([key, column]) => [key, row?.[column] ?? null]))
const toProfile = (row) => ({
  ...Object.fromEntries(Object.entries(pick(row, PROFILE_COLUMNS)).map(([k, v]) => [k, v ?? ''])),
  // 화면 입력칸 값이라 글자로 둡니다. 무료배송 기준이 ''이면 무료배송 없음
  shippingFee: row?.shipping_fee == null ? '' : String(row.shipping_fee),
  freeShippingOver: row?.free_shipping_over == null ? '' : String(row.free_shipping_over),
})

/**
 * 배송비 입력값을 확인합니다. 칸을 아예 보내지 않으면 바꾸지 않습니다.
 * @returns {{error: string} | {row: object}}
 */
function shippingRow(body) {
  const row = {}
  if (body?.shippingFee !== undefined) {
    const fee = String(body.shippingFee).replace(/[,\s원]/g, '')
    if (!/^\d+$/.test(fee) || Number(fee) > MAX_SHIPPING_FEE) {
      return { error: `배송비는 0~${MAX_SHIPPING_FEE.toLocaleString('ko-KR')}원 사이 숫자로 적어 주세요.` }
    }
    row.shipping_fee = Number(fee)
  }
  if (body?.freeShippingOver !== undefined) {
    const over = String(body.freeShippingOver ?? '').replace(/[,\s원]/g, '')
    if (over && (!/^\d+$/.test(over) || Number(over) < 1 || Number(over) > MAX_FREE_SHIPPING_OVER)) {
      return { error: `무료배송 기준은 1~${MAX_FREE_SHIPPING_OVER.toLocaleString('ko-KR')}원 사이 숫자로 적거나 비워 주세요.` }
    }
    row.free_shipping_over = over ? Number(over) : null
  }
  return { row }
}
const toFarmer = (row) => ({
  // id는 화면 주소(/people/1)에 쓰는 숫자입니다. 고정 uuid가 아닌 새 농가는 uuid 그대로 둡니다.
  id: farmerNo(row.id) ?? row.id,
  uuid: row.id,
  sellerId: row.seller_id,
  name: row.name,
  region: row.region,
  years: row.years,
  image: row.image_url,
  quote: row.quote,
  story: row.story ?? [],
})

/**
 * 농가와 그 농가를 등록한 판매자 정보.
 *
 * @param {number | string} [farmerId] 화면 숫자 id 또는 farmers.id(uuid)
 * @returns {Promise<{farmer: object, profile: Record<string, string>} | null>}
 */
export async function getSellerAccount(farmerId = DEFAULT_FARMER) {
  const uuid = toUuid(farmerId ?? DEFAULT_FARMER)
  const farmer = must(await db().from('farmers').select(FARMER_COLUMNS).eq('id', uuid).maybeSingle())
  return farmer && withProfile(farmer)
}

/**
 * 로그인한 판매자 본인의 농가·판매자 정보. 다른 판매자의 농가는 farmerId를 줘도 찾지 않습니다.
 *
 * @param {string} sellerId 세션으로 확인된 auth.users.id
 * @param {number | string} [farmerId] 판매자가 농가를 여럿 둔 경우 고를 농가. 없으면 가장 먼저 만든 농가
 * @returns {Promise<{farmer: object, profile: Record<string, string>} | null>}
 */
export async function getSellerAccountFor(sellerId, farmerId) {
  let query = db().from('farmers').select(FARMER_COLUMNS).eq('seller_id', sellerId)
  if (farmerId != null && farmerId !== '') {
    const uuid = toUuid(farmerId)
    if (!UUID.test(uuid)) return null
    query = query.eq('id', uuid)
  }
  const [farmer] = must(await query.order('created_at').limit(1))
  return farmer ? withProfile(farmer) : null
}

async function withProfile(farmer) {
  const columns = `${Object.values(PROFILE_COLUMNS).join(', ')}, ${SHIPPING_COLUMNS}`
  const row = must(await db().from('seller_profiles').select(columns).eq('user_id', farmer.seller_id).maybeSingle())
  return { farmer: toFarmer(farmer), profile: toProfile(row) }
}

/**
 * 판매자 정보(/seller/settings)를 저장합니다. 상품을 올릴 때 생산자·소재지·연락처로 들어가고,
 * 상품 페이지의 '판매자 정보'에 그대로 나갑니다. 배송비·무료배송 기준은 장바구니·상품 상세 배송 안내에 쓰입니다.
 *
 * @returns {Promise<{error: string, status?: number} | {profile: Record<string, string>}>}
 */
export async function updateSellerProfile(farmerId, body) {
  const account = await getSellerAccount(farmerId)
  if (!account) return { error: '농가 정보를 찾을 수 없습니다.', status: 404 }

  const values = Object.fromEntries(Object.keys(PROFILE_COLUMNS).map((key) => [key, String(body?.[key] ?? '').trim().slice(0, 200)]))
  const missing = Object.entries(REQUIRED).filter(([key]) => !values[key]).map(([, label]) => label)
  if (missing.length) return { error: `다음 항목을 적어 주세요: ${missing.join(', ')}` }
  // 사업자등록번호는 입점 신청 때 국세청 확인·관리자 승인을 거친 값입니다. 서버 키로 쓰면 DB 트리거
  // (seller_profiles_guard)를 건너뛰므로 여기서 막습니다. 바꾸려면 관리자에게 다시 확인받아야 합니다.
  if (normalizeBizNumber(values.bizNumber) !== normalizeBizNumber(account.profile.bizNumber)) {
    return { error: '사업자등록번호는 여기서 바꿀 수 없어요. 바뀌었다면 관리자에게 문의해 주세요.' }
  }

  const shipping = shippingRow(body)
  if (shipping.error) return { error: shipping.error }

  const { bizNumber: _biz, ...editable } = PROFILE_COLUMNS
  const row = {
    ...Object.fromEntries(Object.entries(editable).map(([key, column]) => [column, values[key] || null])),
    ...shipping.row,
  }
  const columns = `${Object.values(PROFILE_COLUMNS).join(', ')}, ${SHIPPING_COLUMNS}`
  const saved = must(await db().from('seller_profiles').update(row).eq('user_id', account.farmer.sellerId).select(columns).maybeSingle())
  if (!saved) return { error: '판매자 정보가 DB에 없습니다. 관리자에게 문의해 주세요.', status: 404 }
  return { profile: toProfile(saved) }
}

/**
 * 농가 소개(상품 상세의 '농가 이야기')를 저장합니다.
 * 이름·지역은 앞으로 올리는 상품의 생산자·원산지로 들어갑니다. (이미 올린 상품은 그대로)
 *
 * @returns {Promise<{error: string, status?: number} | {farmer: object}>}
 */
export async function updateFarmer(farmerId, body) {
  const account = await getSellerAccount(farmerId)
  if (!account) return { error: '농가 정보를 찾을 수 없습니다.', status: 404 }

  const name = String(body?.name ?? '').trim().slice(0, 40)
  const region = String(body?.region ?? '').trim().slice(0, 40)
  if (!name) return { error: '농가 이름을 적어 주세요.' }
  if (!region) return { error: '지역(원산지)을 적어 주세요.' }
  const years = body?.years === '' || body?.years == null ? null : Number(body.years)
  if (years !== null && !(Number.isInteger(years) && years > 0 && years <= 100)) return { error: '농사 경력은 1~100년 사이 숫자로 적어 주세요.' }
  const image = body?.image || null
  // 새 사진은 우리 저장소 주소만 받습니다. 원래 있던 사진(seed의 /images/… 등)은 그대로 두는 것도 허용합니다.
  if (image && image !== account.farmer.image && !isProductImageUrl(image)) return { error: '농가 사진을 다시 올려 주세요.' }

  const row = {
    name,
    region,
    years,
    quote: String(body?.quote ?? '').trim().slice(0, 120) || null,
    // 문단은 빈 줄로 나눠 받습니다.
    story: String(body?.story ?? '')
      .split(/\n\s*\n/)
      .map((p) => p.trim().slice(0, 600))
      .filter(Boolean)
      .slice(0, 5),
    image_url: image,
  }
  // 손님에게 그대로 보이는 글이라 상품 문구와 같은 금지 표현 검사를 합니다.
  const banned = await findBannedWords({ quote: row.quote ?? '', story: row.story })
  if (banned.length) return { error: `쓸 수 없는 표현이 있어요: ${[...new Set(banned.map((b) => b.text))].join(', ')}` }
  const saved = must(await db().from('farmers').update(row).eq('id', account.farmer.uuid).select(FARMER_COLUMNS).single())
  return { farmer: toFarmer(saved) }
}
