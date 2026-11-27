import 'server-only'
import { revalidateTag } from 'next/cache'
import { company } from '@/data/company.js'
import { db, must } from '@/lib/db/supabase.js'
import { SITE_SETTINGS_TAG, readAlimtalkOff, readReviewPointsRow, readSiteSettingsRow } from '@/lib/settings/site.js'
import { reviewPointsFallback } from '@/lib/shop/points.js'
import { TEMPLATES } from '@/lib/notify/alimtalk.js'

// 관리자 → 설정. site_settings(id = 1 한 줄)를 화면 모양으로 바꿔 읽고, 섹션별로 저장합니다.
// 알림 수신자는 alert_recipients(text[])에 한 명씩 JSON 문자열로 넣습니다.
// 저장하면 쇼핑몰 쪽 캐시(src/lib/settings/site.js)를 비워 푸터·기본 배송비에 바로 반영됩니다.

const fail = (error, status = 400) => ({ error, status })

const parseRecipient = (raw, i) => {
  try {
    const r = JSON.parse(raw)
    return {
      id: r.id || `rc${i}`,
      name: r.name ?? '',
      email: r.email ?? '',
      phone: r.phone ?? '',
      channels: Array.isArray(r.channels) ? r.channels : ['email'],
      topics: Array.isArray(r.topics) ? r.topics : ['all'],
    }
  } catch {
    // 예전처럼 이메일만 들어 있던 값
    return { id: `rc${i}`, name: '', email: String(raw), phone: '', channels: ['email'], topics: ['all'] }
  }
}

const toView = (s) => ({
  shipping: {
    baseFee: s.shipping_fee ?? 3500,
    freeOver: s.free_shipping_over ?? 50000,
    cutoffHour: s.ship_cutoff_hour ?? 14,
  },
  schedule: {
    autoConfirmDays: s.auto_confirm_days ?? 7,
    unansweredAlertDays: s.unanswered_alert_days ?? 2,
    unshippedAlertDays: s.unshipped_alert_days ?? 3,
    reviewRequestDays: s.review_request_days ?? 3,
    pendingOrderExpireMin: s.pending_order_expire_min ?? 30,
  },
  commissionRate: Number(s.default_commission_rate ?? 10),
  // 비어 있으면 지금 쇼핑몰에 보이는 값(src/data/company.js)으로 채워 둡니다.
  business: {
    name: s.company_name ?? company.name,
    ceo: s.company_ceo ?? company.ceo,
    address: s.company_address ?? company.address,
    phone: s.company_phone ?? company.phone,
    email: s.company_email ?? company.email,
    bizNumber: s.company_biz_number ?? company.bizNumber,
    mailOrderNumber: s.company_mail_order_no ?? company.mailOrderNumber,
  },
  recipients: (s.alert_recipients ?? []).map(parseRecipient),
  updatedAt: s.updated_at ?? null,
})

export async function getAdminSettings() {
  const [row, alimtalkOff, points] = await Promise.all([
    readSiteSettingsRow(),
    readAlimtalkOff().catch(() => []),
    readReviewPointsRow().catch(() => ({ on: true, photo: null, text: null })),
  ])
  // 금액을 따로 정하지 않았으면 지금 적용 중인 값(환경 변수·기본값)을 보여 줍니다.
  const fallback = reviewPointsFallback()
  return {
    ...toView(row),
    alimtalk: { off: alimtalkOff },
    reviewPoints: { on: points.on, photo: points.photo ?? fallback.photo, text: points.text ?? fallback.text },
  }
}

// 구매 후기 적립금: { on, photo, text }
const MAX_REVIEW_POINTS = 100_000
function reviewPoints(values) {
  if (typeof values?.on !== 'boolean') return { error: '적립금 켜기 값이 올바르지 않습니다.' }
  const row = { review_points_on: values.on }
  for (const [key, column, label] of [['photo', 'review_points_photo', '사진 후기 적립금'], ['text', 'review_points_text', '글 후기 적립금']]) {
    const n = Number(values[key])
    if (values[key] === '' || values[key] == null || !Number.isInteger(n)) return { error: `${label}은(는) 정수로 입력하세요.` }
    if (n < 0 || n > MAX_REVIEW_POINTS) return { error: `${label}은(는) 0~${MAX_REVIEW_POINTS.toLocaleString('ko-KR')}원 사이여야 합니다.` }
    row[column] = n
  }
  return { row }
}

// 알림톡 종류별 끄기: { off: ['shipped', ...] }
function alimtalk(values) {
  const keys = new Set(TEMPLATES.map((t) => t.key))
  const off = Array.isArray(values?.off) ? [...new Set(values.off.filter((k) => keys.has(k)))] : null
  if (!off) return { error: '알림톡 설정 값이 올바르지 않습니다.' }
  return { row: { alimtalk_off: off } }
}

// 숫자 칸 확인: [화면 이름, DB 칸, 이름, 최대, 정수 여부]
const NUMBER_FIELDS = {
  shipping: [
    ['baseFee', 'shipping_fee', '기본 배송비', 1_000_000],
    ['freeOver', 'free_shipping_over', '무료배송 기준 금액', 100_000_000],
    ['cutoffHour', 'ship_cutoff_hour', '당일 발송 마감 시각', 23],
  ],
  schedule: [
    ['autoConfirmDays', 'auto_confirm_days', '자동 구매확정', 60],
    ['unansweredAlertDays', 'unanswered_alert_days', '판매자 미답변 알림', 30],
    ['unshippedAlertDays', 'unshipped_alert_days', '미발송 알림', 60],
    ['reviewRequestDays', 'review_request_days', '구매 후기 요청', 60],
    ['pendingOrderExpireMin', 'pending_order_expire_min', '결제 대기 주문 자동 취소', 1440],
  ],
}

function numbers(section, values) {
  const row = {}
  for (const [key, column, label, max] of NUMBER_FIELDS[section]) {
    const n = Number(values?.[key])
    if (values?.[key] === '' || values?.[key] == null || !Number.isInteger(n)) return { error: `${label}은(는) 정수로 입력하세요.` }
    if (n < 0 || n > max) return { error: `${label}은(는) 0~${max.toLocaleString('ko-KR')} 사이여야 합니다.` }
    row[column] = n
  }
  return { row }
}

const EMAIL = /^\S+@\S+\.\S+$/
const BUSINESS = [
  ['name', 'company_name', '상호', 100],
  ['ceo', 'company_ceo', '대표자', 50],
  ['address', 'company_address', '주소', 200],
  ['phone', 'company_phone', '전화', 30],
  ['email', 'company_email', '이메일', 100],
  ['bizNumber', 'company_biz_number', '사업자등록번호', 30],
  ['mailOrderNumber', 'company_mail_order_no', '통신판매업 신고번호', 50],
]
const CHANNELS = ['email', 'alimtalk']

function business(values) {
  const row = {}
  for (const [key, column, label, max] of BUSINESS) {
    const v = typeof values?.[key] === 'string' ? values[key].trim() : ''
    if (!v) return { error: `${label}을(를) 입력하세요.` }
    if (v.length > max) return { error: `${label}은(는) ${max}자까지 넣을 수 있어요.` }
    row[column] = v
  }
  if (!EMAIL.test(row.company_email)) return { error: '이메일 형식을 확인하세요.' }
  return { row }
}

function recipients(list) {
  if (!Array.isArray(list) || list.length === 0) return { error: '수신자를 한 명 이상 두세요.' }
  if (list.length > 20) return { error: '수신자는 20명까지 둘 수 있어요.' }
  const out = []
  for (const r of list) {
    const item = {
      id: String(r?.id ?? '').slice(0, 40),
      name: String(r?.name ?? '').trim().slice(0, 30),
      email: String(r?.email ?? '').trim().slice(0, 100),
      phone: String(r?.phone ?? '').trim().slice(0, 30),
      channels: (Array.isArray(r?.channels) ? r.channels : []).filter((c) => CHANNELS.includes(c)),
      topics: (Array.isArray(r?.topics) ? r.topics : []).map(String).slice(0, 20),
    }
    if (!item.name) return { error: '이름을 입력하세요.' }
    if (!EMAIL.test(item.email)) return { error: '이메일 형식을 확인하세요.' }
    if (!item.channels.length) return { error: '받을 채널을 하나 이상 고르세요.' }
    if (item.channels.includes('alimtalk') && !item.phone) return { error: '알림톡을 받으려면 연락처를 입력하세요.' }
    if (!item.topics.length) return { error: '받을 알림을 하나 이상 고르세요.' }
    out.push(JSON.stringify(item))
  }
  return { row: { alert_recipients: out } }
}

function commission(values) {
  const n = Number(values?.rate)
  if (values?.rate === '' || values?.rate == null || !Number.isFinite(n)) return { error: '수수료율은 숫자로 입력하세요.' }
  if (n < 0 || n > 100) return { error: '수수료율은 0~100 사이여야 합니다.' }
  return { row: { default_commission_rate: Math.round(n * 100) / 100 } }
}

const SECTIONS = {
  shipping: (v) => numbers('shipping', v),
  schedule: (v) => numbers('schedule', v),
  commission,
  business,
  recipients,
  alimtalk,
  reviewPoints,
}

/** 섹션 하나 저장 → { settings } 또는 { error, status } */
export async function saveSettingsSection(section, values) {
  const build = SECTIONS[section]
  if (!build) return fail('없는 설정 항목입니다.', 404)
  const { error, row } = build(values)
  if (error) return fail(error)
  const rows = must(
    await db()
      .from('site_settings')
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select('id'),
  )
  if (!rows.length) must(await db().from('site_settings').insert({ id: 1, ...row }).select('id'))
  revalidateTag(SITE_SETTINGS_TAG, { expire: 0 })
  return { settings: await getAdminSettings() }
}
