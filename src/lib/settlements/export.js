import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 정산 엑셀·수수료 세금계산서 자료에 넣을 데이터를 DB에서 읽습니다. (엑셀 만들기는 excel.js)
// 권한 확인은 부르는 API 라우트가 합니다. 판매자용은 반드시 sellerId를 넘겨 자기 정산만 읽게 하세요.
// 정산 계좌번호(민감정보)는 엑셀에 넣지 않으므로 읽지도 않습니다.

const DAY = 86_400_000
const PAGE = 1000

const fail = (error, status = 400) => ({ error, status })
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

/** KST 'YYYY-MM-DD HH:mm' */
const kst = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : '')

export const EXPORT_STATUSES = ['all', 'scheduled', 'held', 'paid']
const STATUS_TEXT = { all: '전체', scheduled: '지급 예정', held: '지급 보류', paid: '지급 완료' }
const MAX_SETTLEMENTS = 5000

/**
 * 쿼리 문자열의 기간·상태 필터를 검사합니다. 기간은 정산 기간 종료일(period_end) 기준, 비우면 제한 없음.
 * @returns {{ from: string, to: string, status: string } | { error: string, status: number }}
 */
export function parseSettlementFilter(searchParams) {
  const from = searchParams.get('from') || ''
  const to = searchParams.get('to') || ''
  const status = searchParams.get('status') || 'all'
  if ((from && !isDay(from)) || (to && !isDay(to))) return fail('기간 날짜를 확인하세요.')
  if (from && to && from > to) return fail('시작 날짜가 끝 날짜보다 늦습니다.')
  if (!EXPORT_STATUSES.includes(status)) return fail('알 수 없는 상태입니다.')
  return { from, to, status }
}

/** 엑셀 메모에 적을 조건 설명 */
export function describeFilter({ from, to, status }) {
  const range = from || to ? `${from || '처음'} ~ ${to || '지금'}` : '전체 기간'
  return [`조건: 정산 기간 종료일 ${range} · 상태 ${STATUS_TEXT[status]}`]
}

const ORDER_ITEMS_LABEL = (items) =>
  (items ?? []).map((i) => `${i.product_name}${i.option_label ? ` ${i.option_label}` : ''} ×${i.qty}`).join(', ')

function toExportSettlement(s) {
  return {
    id: s.id,
    sellerId: s.seller_id,
    sellerName: s.seller_profiles?.shop_name ?? '-',
    periodStart: s.period_start,
    periodEnd: s.period_end,
    period: `${s.period_start} ~ ${s.period_end}`,
    orderCount: s.settlement_items?.[0]?.count ?? 0,
    sales: s.sales,
    refunds: s.refunds,
    net: s.sales - s.refunds,
    commissionRate: Number(s.commission_rate),
    commission: s.commission,
    pgFee: s.pg_fee ?? 0,
    payout: s.payout_amount,
    status: s.status,
    payoutDate: s.payout_date ?? '',
    paidAt: kst(s.paid_at),
    holdReason: s.hold_reason ?? '',
  }
}

const SETTLEMENT_COLUMNS =
  'id, seller_id, period_start, period_end, sales, refunds, commission_rate, commission, pg_fee, payout_amount, ' +
  'status, payout_date, paid_at, hold_reason, seller_profiles(shop_name), settlement_items(count)'

/** 정산 목록. 1000건씩 나눠 읽습니다. (Supabase 기본 최대 행 수) */
async function readSettlements(build) {
  const rows = []
  for (let offset = 0; offset < MAX_SETTLEMENTS; offset += PAGE) {
    const page = must(await build().range(offset, offset + PAGE - 1))
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return rows
}

/** 근거 주문(settlement_items + 주문). 정산 id를 나눠 묻고, 각 묶음도 1000건씩 읽습니다. */
async function readItems(settlements) {
  const byId = Object.fromEntries(settlements.map((s) => [s.id, s]))
  const ids = settlements.map((s) => s.id)
  const rows = []
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    for (let offset = 0; ; offset += PAGE) {
      const page = must(
        await db()
          .from('settlement_items')
          .select(
            'settlement_id, order_id, amount, commission, pg_fee, ' +
              'orders(group_id, amount, shipping_fee, created_at, refunds(amount, status), order_items(product_name, option_label, qty))',
          )
          .in('settlement_id', chunk)
          .order('settlement_id')
          .order('order_id')
          .range(offset, offset + PAGE - 1),
      )
      rows.push(...page)
      if (page.length < PAGE) break
    }
  }
  return rows
    .map((it) => {
      const s = byId[it.settlement_id]
      const o = it.orders ?? {}
      const orderTotal = (o.amount ?? 0) + (o.shipping_fee ?? 0)
      return {
        settlementId: it.settlement_id,
        sellerName: s?.sellerName ?? '-',
        period: s?.period ?? '',
        orderId: it.order_id,
        groupId: o.group_id ?? '',
        orderedAt: kst(o.created_at),
        itemsLabel: ORDER_ITEMS_LABEL(o.order_items),
        orderTotal,
        // 정산 만들 때 반영된 환불 = 주문 금액 − 정산 대상. (그 뒤 생긴 환불은 정산에 들어가지 않았으므로 빼지 않습니다)
        refunded: Math.max(0, orderTotal - it.amount),
        amount: it.amount,
        commission: it.commission,
        pgFee: it.pg_fee ?? 0,
        payout: it.amount - it.commission - (it.pg_fee ?? 0),
      }
    })
    .sort(
      (a, b) =>
        a.sellerName.localeCompare(b.sellerName, 'ko') ||
        a.period.localeCompare(b.period) ||
        a.orderedAt.localeCompare(b.orderedAt),
    )
}

/**
 * 정산 엑셀에 넣을 정산과 근거 주문.
 * @param {{ from: string, to: string, status: string }} filter
 * @param {string} [sellerId] 판매자 본인 것만 읽을 때 (판매자 센터)
 */
export async function loadSettlementExport(filter, sellerId) {
  const rows = await readSettlements(() => {
    let q = db().from('settlements').select(SETTLEMENT_COLUMNS)
    if (sellerId) q = q.eq('seller_id', sellerId)
    if (filter.from) q = q.gte('period_end', filter.from)
    if (filter.to) q = q.lte('period_end', filter.to)
    if (filter.status !== 'all') q = q.eq('status', filter.status)
    return q.order('period_end', { ascending: false }).order('id')
  })
  const settlements = rows
    .map(toExportSettlement)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || a.sellerName.localeCompare(b.sellerName, 'ko'))
  return { settlements, items: await readItems(settlements) }
}

/**
 * 수수료 세금계산서 자료의 월·기준을 검사합니다.
 * @returns {{ month: string, basis: 'period_end' | 'paid' } | { error: string, status: number }}
 */
export function parseTaxFilter(searchParams) {
  const month = searchParams.get('month') || ''
  const basis = searchParams.get('basis') || 'period_end'
  if (!isMonth(month)) return fail('월을 YYYY-MM 모양으로 고르세요.')
  if (basis !== 'period_end' && basis !== 'paid') return fail('기준은 정산 기간 종료일 또는 지급 완료일입니다.')
  return { month, basis }
}

/**
 * 그 달 수수료 세금계산서에 들어갈 정산과 판매자(공급받는자) 정보.
 *   period_end  정산 기간 종료일이 그 달인 정산 (상태 무관)
 *   paid        지급 완료일(KST)이 그 달인 지급 완료 정산
 */
export async function loadTaxInvoiceData({ month, basis }) {
  const [y, m] = month.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  const rows = await readSettlements(() => {
    let q = db().from('settlements').select(SETTLEMENT_COLUMNS)
    if (basis === 'paid') {
      const start = new Date(`${month}-01T00:00:00+09:00`)
      const end = new Date(`${next}-01T00:00:00+09:00`)
      q = q.eq('status', 'paid').gte('paid_at', start.toISOString()).lt('paid_at', end.toISOString())
    } else {
      const lastDay = new Date(new Date(`${next}-01T00:00:00Z`).getTime() - DAY).toISOString().slice(0, 10)
      q = q.gte('period_end', `${month}-01`).lte('period_end', lastDay)
    }
    return q.order('period_end').order('id')
  })
  const settlements = rows.map(toExportSettlement)

  const sellerIds = [...new Set(settlements.map((s) => s.sellerId))]
  const sellers = {}
  for (let i = 0; i < sellerIds.length; i += 200) {
    const profiles = must(
      await db()
        .from('seller_profiles')
        .select('user_id, shop_name, biz_number, ceo, address, contact_email')
        .in('user_id', sellerIds.slice(i, i + 200)),
    )
    for (const p of profiles) {
      sellers[p.user_id] = { shopName: p.shop_name, bizNumber: p.biz_number, ceo: p.ceo, address: p.address, email: p.contact_email }
    }
  }
  return { settlements, sellers }
}
