import 'server-only'
import { unstable_cache } from 'next/cache'
import { company } from '@/data/company.js'
import { SHIPPING_RULES } from '@/data/shipping.js'
import { db } from '@/lib/db/supabase.js'

// 사이트 설정(site_settings, 한 줄짜리 표)을 쇼핑몰 화면·서버에서 읽습니다. 관리자 → 설정에서 고칩니다.
// 자주 읽으므로 캐시해 두고, 관리자가 저장하면 SITE_SETTINGS_TAG로 바로 비웁니다. (src/lib/admin/settings.js)
// DB를 못 읽거나 비어 있는 칸은 코드에 적힌 기본값(src/data/company.js · shipping.js)을 씁니다.

export const SITE_SETTINGS_TAG = 'site-settings'

const COLUMNS =
  'shipping_fee, free_shipping_over, ship_cutoff_hour, ship_weekdays, auto_confirm_days, default_commission_rate, ' +
  'company_name, company_ceo, company_address, company_phone, company_email, company_biz_number, company_mail_order_no, ' +
  'unshipped_alert_days, unanswered_alert_days, review_request_days, pending_order_expire_min, alert_recipients, updated_at'

export async function readSiteSettingsRow() {
  const { data, error } = await db().from('site_settings').select(COLUMNS).eq('id', 1).maybeSingle()
  if (error) throw new Error(`Supabase: ${error.message}`)
  return data ?? {}
}

const cachedRow = unstable_cache(
  async () => {
    try {
      return await readSiteSettingsRow()
    } catch (error) {
      console.error('[settings] 사이트 설정을 읽지 못해 기본값을 씁니다', error.message)
      return {}
    }
  },
  ['site-settings-row'],
  { tags: [SITE_SETTINGS_TAG], revalidate: 3600 },
)

/** 푸터·상품 고시 등에 쓰는 사업자 정보. 비어 있는 칸은 src/data/company.js 값 */
export async function getCompany() {
  const s = await cachedRow()
  return {
    ...company,
    name: s.company_name || company.name,
    ceo: s.company_ceo || company.ceo,
    address: s.company_address || company.address,
    phone: s.company_phone || company.phone,
    email: s.company_email || company.email,
    bizNumber: s.company_biz_number || company.bizNumber,
    mailOrderNumber: s.company_mail_order_no || company.mailOrderNumber,
  }
}

/** 판매자가 따로 정하지 않았을 때 쓰는 기본 배송 규칙 */
export async function getShippingDefaults() {
  const s = await cachedRow()
  return {
    ...SHIPPING_RULES,
    fee: s.shipping_fee ?? SHIPPING_RULES.fee,
    freeOver: s.free_shipping_over ?? SHIPPING_RULES.freeOver,
    cutoffHour: s.ship_cutoff_hour ?? SHIPPING_RULES.cutoffHour,
    shipWeekdays: s.ship_weekdays?.length ? s.ship_weekdays : SHIPPING_RULES.shipWeekdays,
  }
}

/** 관리자 알림 기준값 (대시보드 처리할 일) */
export async function getAlertRules() {
  const s = await cachedRow()
  return {
    unansweredAlertDays: s.unanswered_alert_days ?? 2,
    unshippedAlertDays: s.unshipped_alert_days ?? 3,
  }
}

/** 주문 자동 처리 기준값 (src/lib/shop/orderJobs.js) */
export async function getOrderRules() {
  const s = await cachedRow()
  return {
    autoConfirmDays: s.auto_confirm_days ?? 7,
    reviewRequestDays: s.review_request_days ?? 3,
    pendingExpireMin: s.pending_order_expire_min ?? 30,
  }
}

/** 새로 승인하는 판매자에게 줄 기본 수수료율(%) */
export async function getDefaultCommissionRate() {
  const s = await cachedRow()
  return s.default_commission_rate == null ? 10 : Number(s.default_commission_rate)
}

// 알림톡 종류별 끄기 (0036). 칸이 아직 없거나 못 읽으면 아무것도 끄지 않은 것으로 봅니다.
export async function readAlimtalkOff() {
  const { data, error } = await db().from('site_settings').select('alimtalk_off').eq('id', 1).maybeSingle()
  if (error) throw new Error(`Supabase: ${error.message}`)
  return data?.alimtalk_off ?? []
}

const cachedAlimtalkOff = unstable_cache(
  async () => {
    try {
      return await readAlimtalkOff()
    } catch {
      return []
    }
  },
  ['site-settings-alimtalk-off'],
  { tags: [SITE_SETTINGS_TAG], revalidate: 3600 },
)

/** 관리자가 끈 알림톡 종류 key 목록 */
export const getAlimtalkOff = () => cachedAlimtalkOff()

// 구매 후기 적립금 (0037). 칸이 아직 없거나 못 읽으면 켜짐 + 금액은 환경 변수·기본값(null)으로 봅니다.
const REVIEW_POINTS_DEFAULT = { on: true, photo: null, text: null }

export async function readReviewPointsRow() {
  const { data, error } = await db()
    .from('site_settings')
    .select('review_points_on, review_points_photo, review_points_text')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw new Error(`Supabase: ${error.message}`)
  return {
    on: data?.review_points_on ?? true,
    photo: data?.review_points_photo ?? null,
    text: data?.review_points_text ?? null,
  }
}

const cachedReviewPoints = unstable_cache(
  async () => {
    try {
      return await readReviewPointsRow()
    } catch {
      return REVIEW_POINTS_DEFAULT
    }
  },
  ['site-settings-review-points'],
  { tags: [SITE_SETTINGS_TAG], revalidate: 3600 },
)

/** 관리자가 정한 구매 후기 적립 설정 { on, photo, text } (금액 null = 따로 안 정함) */
export const getReviewPointsSettings = () => cachedReviewPoints()
