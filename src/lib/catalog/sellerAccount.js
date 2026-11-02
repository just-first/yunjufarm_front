import 'server-only'
import { farmerNo, farmerUuid } from '@/lib/db/ids.js'
import { db, must } from '@/lib/db/supabase.js'

// 생산자 센터가 쓰는 농가·판매자 정보입니다. public.farmers · public.seller_profiles
//
// 생산자 로그인이 붙기 전이라 화면은 1번 농가로 로그인한 것처럼 봅니다.
// 로그인이 생기면 farmerId 대신 auth.uid()로 seller_profiles·farmers를 찾으세요.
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// 화면 숫자 id(1)와 DB uuid 둘 다 받습니다.
const toUuid = (id) => (UUID.test(String(id)) ? String(id) : farmerUuid(id))

const toProfile = (row) =>
  Object.fromEntries(Object.entries(PROFILE_COLUMNS).map(([key, column]) => [key, row?.[column] ?? '']))

/**
 * 농가와 그 농가를 등록한 판매자 정보.
 *
 * @param {number | string} [farmerId] 화면 숫자 id 또는 farmers.id(uuid)
 * @returns {Promise<{farmer: {id: number|string, uuid: string, sellerId: string, name: string, region: string|null}, profile: Record<string, string>} | null>}
 */
export async function getSellerAccount(farmerId = DEFAULT_FARMER) {
  const uuid = toUuid(farmerId ?? DEFAULT_FARMER)
  const farmer = must(await db().from('farmers').select('id, seller_id, name, region').eq('id', uuid).maybeSingle())
  if (!farmer) return null
  const profile = must(
    await db().from('seller_profiles').select(Object.values(PROFILE_COLUMNS).join(', ')).eq('user_id', farmer.seller_id).maybeSingle(),
  )
  return {
    // id는 화면 주소(/people/1)에 쓰는 숫자입니다. 고정 uuid가 아닌 새 농가는 uuid 그대로 둡니다.
    farmer: { id: farmerNo(farmer.id) ?? farmer.id, uuid: farmer.id, sellerId: farmer.seller_id, name: farmer.name, region: farmer.region },
    profile: toProfile(profile),
  }
}

/**
 * 판매자 정보(/seller/settings)를 저장합니다. 상품을 올릴 때 생산자·소재지·연락처로 들어갑니다.
 *
 * @returns {Promise<{error: string, status?: number} | {profile: Record<string, string>}>}
 */
export async function updateSellerProfile(farmerId, body) {
  const account = await getSellerAccount(farmerId)
  if (!account) return { error: '농가 정보를 찾을 수 없습니다.', status: 404 }

  const values = Object.fromEntries(Object.keys(PROFILE_COLUMNS).map((key) => [key, String(body?.[key] ?? '').trim().slice(0, 200)]))
  const missing = Object.entries(REQUIRED).filter(([key]) => !values[key]).map(([, label]) => label)
  if (missing.length) return { error: `다음 항목을 적어 주세요: ${missing.join(', ')}` }

  const row = Object.fromEntries(Object.entries(PROFILE_COLUMNS).map(([key, column]) => [column, values[key] || null]))
  const saved = must(
    await db().from('seller_profiles').update(row).eq('user_id', account.farmer.sellerId).select(Object.values(PROFILE_COLUMNS).join(', ')).maybeSingle(),
  )
  if (!saved) return { error: '판매자 정보가 DB에 없습니다. 관리자에게 문의해 주세요.', status: 404 }
  return { profile: toProfile(saved) }
}
