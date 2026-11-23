import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import { SCORE_DAYS, scoreSeller, scoreSince, sellerShipRules } from './scoreRules.js'

// 판매자 운영 점수 읽기. 계산 규칙·등급 기준은 scoreRules.js에 있습니다.
// 판매자 수만큼 따로 묻지 않고 주문·문의·판매자 발송 규칙을 한 번씩만 읽어 서버에서 나눠 계산합니다.
// 표시용입니다 — 이 결과로 판매를 막는 등 자동 처리는 하지 않습니다.

const PAGE = 1000 // Supabase가 한 번에 돌려주는 최대 행 수

const ORDER_SELECT =
  'id, seller_id, status, created_at, shipments(shipped_at), refunds(kind, status, requested_by), disputes(id), ' +
  'order_groups!inner(buyer_id, ordered_at, payments(paid_at))'
const INQUIRY_SELECT = 'id, seller_id, created_at, inquiry_messages(author_role, created_at)'

/** 1000행씩 끝까지 읽기 (key 순서로 나눠 읽어 빠지거나 겹치는 행이 없게) */
async function readAll(build, key = 'id') {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const page = must(await build().order(key).range(from, from + PAGE - 1))
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

const groupBy = (rows) => {
  const map = new Map()
  for (const r of rows) {
    if (!map.has(r.seller_id)) map.set(r.seller_id, [])
    map.get(r.seller_id).push(r)
  }
  return map
}

/**
 * 판매자별 운영 점수 (최근 SCORE_DAYS일).
 * @param {{sellerId?: string, days?: number, now?: Date}} [options] sellerId를 주면 그 판매자만, 없으면 전체
 * @returns {Promise<Record<string, object>>} 판매자 id → scoreSeller() 결과 (+ days). 그대로 화면에 넘겨도 되는 값입니다.
 */
export async function getSellerScores({ sellerId, days = SCORE_DAYS, now = new Date() } = {}) {
  const since = scoreSince(now, days)
  const only = (q) => (sellerId ? q.eq('seller_id', sellerId) : q)

  const [defaults, sellers, orders, inquiries] = await Promise.all([
    getShippingDefaults(),
    readAll(() => {
      const q = db().from('seller_profiles').select('user_id, ship_weekdays, ship_cutoff_hour')
      return sellerId ? q.eq('user_id', sellerId) : q
    }, 'user_id'),
    readAll(() => only(db().from('orders').select(ORDER_SELECT).neq('status', 'pending').gte('created_at', since))),
    readAll(() => only(db().from('inquiries').select(INQUIRY_SELECT).eq('scope', 'seller').gte('created_at', since))),
  ])

  const ordersBy = groupBy(orders)
  const inquiriesBy = groupBy(inquiries)
  return Object.fromEntries(
    sellers.map((s) => [
      s.user_id,
      {
        days,
        ...scoreSeller({
          orderRows: ordersBy.get(s.user_id) ?? [],
          inquiryRows: inquiriesBy.get(s.user_id) ?? [],
          rules: sellerShipRules(defaults, s),
          now,
        }),
      },
    ]),
  )
}

/** 판매자 한 명 (생산자 센터). 판매자 행이 없으면 null */
export async function getSellerScore(sellerId) {
  const scores = await getSellerScores({ sellerId })
  return scores[sellerId] ?? null
}
