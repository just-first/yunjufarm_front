import 'server-only'
import { formatBizNumber, isTestBizNumber, isValidBizNumber, normalizeBizNumber, toYmd } from '@/lib/biz/businessNumber.js'
import { validateBiz } from '@/lib/biz/verify.js'
import { db, must } from '@/lib/db/supabase.js'
import { ExternalApiError } from '@/lib/external/http.js'

// 입점 신청 (구매자 → 판매자). public.seller_profiles에 status 'pending'으로 남기고, 관리자가 승인하면
// 0012의 트리거가 seller 역할과 농가(farmers)를 만들어 줍니다. 승인·반려·정지는 src/lib/admin/sellers.js.
//
// 신청서의 상태 칸(status·사업자 확인 결과)은 판매자가 직접 못 바꾸므로(0012 seller_profiles_guard) 서버 키로 씁니다.
// 그래서 user_id는 반드시 세션으로 확인한 값만 넘겨야 합니다 — 요청 본문의 id를 쓰지 마세요.

const FIELDS = {
  shopName: { column: 'shop_name', label: '상호', required: true },
  ceo: { column: 'ceo', label: '대표자', required: true },
  bizNumber: { column: 'biz_number', label: '사업자등록번호', required: true },
  bizOpenDate: { column: 'biz_open_date', label: '개업일자', required: true },
  mailOrderNumber: { column: 'mail_order_number', label: '통신판매업신고번호' },
  address: { column: 'address', label: '사업장 소재지', required: true },
  contactPhone: { column: 'contact_phone', label: '소비자상담 전화', required: true },
  contactEmail: { column: 'contact_email', label: '이메일' },
}
const COLUMNS = ['status', 'rejected_reason', 'created_at', ...Object.values(FIELDS).map((f) => f.column)].join(', ')

const toApplication = (row) =>
  row && {
    status: row.status, // pending · active · suspended · rejected
    reason: row.rejected_reason, // 반려·정지 사유
    appliedAt: row.created_at,
    form: Object.fromEntries(Object.entries(FIELDS).map(([key, f]) => [key, row[f.column] ?? ''])),
  }

/** 본인 신청서. 신청한 적이 없으면 null */
export async function getSellerApplication(userId) {
  return toApplication(must(await db().from('seller_profiles').select(COLUMNS).eq('user_id', userId).maybeSingle()))
}

// 국세청 진위확인. 키가 없거나 국세청이 응답하지 않으면 확인 없이 접수하고 관리자가 직접 봅니다.
// 테스트용 번호(000-00-00000)는 확인하지 않고 접수합니다. 관리자 화면에 '테스트 번호'로 보입니다.
async function verify(values) {
  if (isTestBizNumber(values.bizNumber)) return { biz_status: null, biz_verified_at: null }
  try {
    const result = await validateBiz({ bizNumber: values.bizNumber, openDate: values.bizOpenDate, ceoName: values.ceo })
    if (!result.valid) return { error: result.message }
    if (result.status && !result.status.active) return { error: `국세청 기준 ${result.status.state} 상태라 입점할 수 없어요.` }
    return { biz_status: result.status?.state ?? null, biz_verified_at: new Date().toISOString() }
  } catch (error) {
    if (!(error instanceof ExternalApiError)) throw error
    console.error('[seller/apply] 국세청 확인을 건너뜁니다:', error.message)
    return { biz_status: null, biz_verified_at: null }
  }
}

/**
 * 입점을 신청합니다. 반려된 적이 있으면 같은 신청서를 고쳐 다시 올립니다.
 *
 * @param {string} userId 세션으로 확인된 auth.users.id
 * @returns {Promise<{error: string, status?: number} | {application: object}>}
 */
export async function submitSellerApplication(userId, body) {
  const values = Object.fromEntries(Object.keys(FIELDS).map((key) => [key, String(body?.[key] ?? '').trim().slice(0, 200)]))
  const missing = Object.entries(FIELDS).filter(([key, f]) => f.required && !values[key]).map(([, f]) => f.label)
  if (missing.length) return { error: `다음 항목을 적어 주세요: ${missing.join(', ')}` }
  if (!isValidBizNumber(values.bizNumber)) return { error: '사업자등록번호 10자리를 확인해 주세요.' }
  const openDate = toYmd(values.bizOpenDate)
  if (!openDate) return { error: '개업일자를 2021-03-05 형식으로 적어 주세요. (사업자등록증에 있어요)' }

  const current = await getSellerApplication(userId)
  if (current && current.status !== 'rejected') {
    const message = {
      pending: '이미 입점 신청을 접수했어요. 관리자 확인을 기다려 주세요.',
      active: '이미 승인된 판매자예요.',
      suspended: '판매가 정지된 계정이에요. 고객센터로 문의해 주세요.',
    }
    return { error: message[current.status] ?? '이미 신청한 계정이에요.', status: 409 }
  }

  const checked = await verify(values)
  if (checked.error) return { error: checked.error }

  const row = {
    ...Object.fromEntries(Object.entries(FIELDS).map(([key, f]) => [f.column, values[key] || null])),
    biz_number: formatBizNumber(normalizeBizNumber(values.bizNumber)),
    biz_open_date: `${openDate.slice(0, 4)}-${openDate.slice(4, 6)}-${openDate.slice(6)}`,
    ...checked,
    status: 'pending',
    rejected_reason: null,
    // 재신청이면 신청일을 다시 접수한 날로 바꿉니다(관리자 목록의 '신청일').
    created_at: new Date().toISOString(),
  }

  const saved = current
    ? must(await db().from('seller_profiles').update(row).eq('user_id', userId).eq('status', 'rejected').select(COLUMNS).maybeSingle())
    : must(await db().from('seller_profiles').insert({ user_id: userId, ...row }).select(COLUMNS).single())
  if (!saved) return { error: '신청 상태가 바뀌었어요. 새로고침 후 다시 시도해 주세요.', status: 409 }
  return { application: toApplication(saved) }
}
