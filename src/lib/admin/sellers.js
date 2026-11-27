import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { isTestBizNumber } from '@/lib/biz/businessNumber.js'
import { getDefaultCommissionRate } from '@/lib/settings/site.js'
import { SOLD_STATUSES } from '@/lib/shop/soldStatus.js'
import { fetchAllResult } from '@/lib/db/fetchAll.js'

// 관리자 → 판매자 관리. 입점 신청(seller_profiles.status = 'pending')을 승인·반려하고, 운영 중인 판매자를 정지·해제합니다.
//
// 승인하면 0012 트리거(seller_profiles_after_approve)가 seller 역할을 주고 농가(farmers)를 만들어, 바로 생산자 센터가 열립니다.
// 정지하면 seller 역할은 남지만 src/lib/auth/serverSession.js의 getSellerUser()가 active만 통과시켜 생산자 센터가 막히고,
// 손님 화면(src/lib/catalog/storefront.js)에서도 그 판매자의 상품·농가가 빠집니다.
//
// 사유는 반려·정지 모두 seller_profiles.rejected_reason 한 칸에 남깁니다(상태로 구분). 다시 승인·해제하면
// 0012의 seller_profiles_guard 트리거가 비웁니다.

export const REASON_MAX = 300

const COLUMNS =
  'user_id, shop_name, ceo, biz_number, biz_open_date, biz_status, biz_verified_at, mail_order_number, address, contact_phone, contact_email, status, rejected_reason, created_at, approved_at, commission_rate'

// 상태 바꾸기: 어느 상태에서 어느 상태로 가는지, 사유가 필요한지
const ACTIONS = {
  approve: { from: 'pending', to: 'active' },
  reject: { from: 'pending', to: 'rejected', reason: true },
  suspend: { from: 'active', to: 'suspended', reason: true },
  resume: { from: 'suspended', to: 'active' },
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : null)

function toSeller(row, stats) {
  const s = stats.get(row.user_id) ?? {}
  return {
    id: row.user_id,
    name: row.shop_name,
    owner: row.ceo ?? '-',
    phone: row.contact_phone,
    email: row.contact_email,
    region: s.region ?? row.address ?? '-',
    address: row.address,
    bizNumber: row.biz_number,
    bizOpenDate: row.biz_open_date,
    bizCheck: isTestBizNumber(row.biz_number)
      ? '테스트 번호 — 국세청 확인 생략'
      : row.biz_verified_at
        ? `국세청 확인 (${row.biz_status ?? '상태 미상'})`
        : '미확인 — 사업자등록증으로 직접 확인',
    mailOrderNumber: row.mail_order_number,
    status: row.status,
    appliedAt: day(row.created_at),
    approvedAt: day(row.approved_at),
    rejectReason: row.status === 'rejected' ? row.rejected_reason : undefined,
    suspendReason: row.status === 'suspended' ? row.rejected_reason : undefined,
    productCount: s.productCount ?? 0,
    monthSales: s.monthSales ?? 0,
    orderCount: s.orderCount ?? 0,
    rating: s.rating ?? null,
    responseRate: s.responseRate ?? null, // 판매자 문의(scope 'seller') 중 답한 비율(%), 문의가 없으면 null
    commissionRate: row.commission_rate == null ? null : Number(row.commission_rate),
  }
}

// 판매자별 상품 수·이번 달 매출·누적 주문·평점·지역(첫 농가)
async function sellerStats(ids) {
  const stats = new Map(ids.map((id) => [id, { productCount: 0, monthSales: 0, orderCount: 0 }]))
  if (!ids.length) return stats
  // 이번 달 1일 0시 (한국 시간). 서버(UTC)의 setHours로 자르면 매달 1일 오전 9시 전 주문이 지난달로 빠집니다.
  const kstMonth = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7)
  const monthStart = new Date(`${kstMonth}-01T00:00:00+09:00`)

  const [products, orders, reviews, farmers, inquiries] = await Promise.all([
    // 합계·건수라 1000줄에서 끊기지 않게 끝까지 읽습니다.
    fetchAllResult(() => db().from('products').select('seller_id').in('seller_id', ids).order('id')),
    fetchAllResult(() => db().from('orders').select('seller_id, amount, created_at').in('seller_id', ids).in('status', SOLD_STATUSES).order('id')),
    fetchAllResult(() =>
      db().from('reviews').select('rating, products!inner(seller_id)').in('products.seller_id', ids).eq('status', 'visible').order('id'),
    ),
    db().from('farmers').select('seller_id, region').in('seller_id', ids).order('created_at'),
    db().from('inquiries').select('seller_id, status').eq('scope', 'seller').in('seller_id', ids),
  ])

  for (const p of must(products)) stats.get(p.seller_id).productCount += 1
  for (const o of must(orders)) {
    const s = stats.get(o.seller_id)
    s.orderCount += 1
    if (new Date(o.created_at) >= monthStart) s.monthSales += o.amount
  }
  const ratings = new Map()
  for (const r of must(reviews)) {
    const list = ratings.get(r.products.seller_id) ?? []
    list.push(r.rating)
    ratings.set(r.products.seller_id, list)
  }
  for (const [id, list] of ratings) stats.get(id).rating = Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10
  for (const f of must(farmers)) {
    const s = stats.get(f.seller_id)
    if (!s.region && f.region) s.region = f.region
  }
  // 문의 응답률 = 답변한 문의 / 받은 문의
  const asked = new Map()
  for (const q of must(inquiries)) {
    const a = asked.get(q.seller_id) ?? { total: 0, answered: 0 }
    a.total += 1
    if (q.status === 'answered') a.answered += 1
    asked.set(q.seller_id, a)
  }
  for (const [id, a] of asked) if (stats.has(id)) stats.get(id).responseRate = Math.round((a.answered / a.total) * 100)
  return stats
}

/** 전체 판매자(입점 신청 포함). 최근 신청이 앞입니다. */
export async function listAdminSellers() {
  const rows = must(await db().from('seller_profiles').select(COLUMNS).order('created_at', { ascending: false }))
  const stats = await sellerStats(rows.map((r) => r.user_id))
  return rows.map((r) => toSeller(r, stats))
}

/** 대시보드 '처리할 일' — 승인 대기 중인 입점 신청 수 */
export async function countPendingSellers() {
  const { count, error } = await db().from('seller_profiles').select('user_id', { count: 'exact', head: true }).eq('status', 'pending')
  must({ data: null, error })
  return count ?? 0
}

/**
 * 입점 승인·반려, 판매 정지·해제.
 *
 * @param {string} sellerId seller_profiles.user_id
 * @param {'approve' | 'reject' | 'suspend' | 'resume'} action
 * @param {string} [reason] 반려·정지 사유 (판매자에게 보여 줄 말)
 * @param {string} adminId 처리한 관리자 (승인 기록 approved_by)
 * @returns {Promise<{error: string, status?: number} | {item: object}>}
 */
export async function changeSellerStatus(sellerId, action, reason, adminId) {
  const rule = ACTIONS[action]
  if (!rule) return { error: 'action은 approve, reject, suspend, resume 중 하나입니다.' }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(sellerId))) {
    return { error: '판매자를 찾을 수 없습니다.', status: 404 }
  }
  const text = String(reason ?? '').trim().slice(0, REASON_MAX)
  if (rule.reason && !text) return { error: '사유를 적어 주세요. 판매자에게 그대로 보여집니다.' }

  const patch = { status: rule.to }
  if (rule.reason) patch.rejected_reason = text
  // 승인할 때 관리자 → 설정의 '기본 수수료율'을 이 판매자에게 적용합니다. (판매자별로 바꾸려면 updateSellerCommission)
  if (action === 'approve') {
    Object.assign(patch, { approved_by: adminId, approved_at: new Date().toISOString(), commission_rate: await getDefaultCommissionRate() })
  }

  // 지금 상태가 맞을 때만 바꿉니다 — 다른 관리자가 먼저 처리했으면 아무것도 바뀌지 않습니다.
  const saved = must(
    await db().from('seller_profiles').update(patch).eq('user_id', sellerId).eq('status', rule.from).select(COLUMNS).maybeSingle(),
  )
  if (!saved) return { error: '이미 처리됐거나 상태가 바뀐 판매자입니다. 새로고침해 주세요.', status: 409 }

  const stats = await sellerStats([sellerId])
  return { item: toSeller(saved, stats) }
}

/**
 * 판매자별 수수료율 바꾸기 (0~100%, 소수 둘째 자리까지). 다음 정산부터 적용되고, 이미 만든 정산은 그대로입니다.
 * @returns {Promise<{error: string, status?: number} | {item: object}>}
 */
export async function updateSellerCommission(sellerId, rate) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(sellerId))) {
    return { error: '판매자를 찾을 수 없습니다.', status: 404 }
  }
  const n = Number(rate)
  if (rate === '' || rate == null || !Number.isFinite(n) || n < 0 || n > 100) return { error: '수수료율은 0~100 사이 숫자로 적어 주세요.' }
  const saved = must(
    await db()
      .from('seller_profiles')
      .update({ commission_rate: Math.round(n * 100) / 100 })
      .eq('user_id', sellerId)
      .select(COLUMNS)
      .maybeSingle(),
  )
  if (!saved) return { error: '판매자를 찾을 수 없습니다.', status: 404 }
  const stats = await sellerStats([sellerId])
  return { item: toSeller(saved, stats) }
}
