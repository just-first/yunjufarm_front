import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 이미 정산에 들어간 주문이 환불·반품되면, 그 정산 금액이 실제보다 큽니다.
// 아직 지급 전(scheduled)인 정산은 '보류'로 돌려 관리자가 금액을 확인한 뒤 풀게 하고,
// 이미 지급된(paid) 정산은 되돌릴 수 없으니 로그만 남깁니다. (다음 정산에서 빼는 일은 관리자가 확인)
//
// 환불 처리 자체를 막으면 안 되므로, 여기서 나는 오류는 로그만 남기고 삼킵니다.

/**
 * @param {string[]} orderIds 환불·반품된 주문 id
 * @param {string} why 보류 사유 앞부분 (예: '부분 환불 3,000원')
 */
export async function holdSettlementsForOrders(orderIds, why) {
  const ids = [...new Set((orderIds ?? []).filter(Boolean))]
  if (!ids.length) return
  try {
    const items = must(
      await db().from('settlement_items').select('settlement_id, order_id, settlements(status)').in('order_id', ids),
    )
    if (!items.length) return

    const bySettlement = new Map()
    for (const it of items) {
      const entry = bySettlement.get(it.settlement_id) ?? { status: it.settlements?.status, orders: 0 }
      entry.orders++
      bySettlement.set(it.settlement_id, entry)
    }

    for (const [settlementId, { status, orders }] of bySettlement) {
      if (status === 'paid') {
        console.error('[settlement] 지급이 끝난 정산의 주문이 환불·반품되었습니다. 다음 정산에서 금액을 확인하세요.', {
          settlementId,
          orderIds: ids,
          why,
        })
        continue
      }
      if (status !== 'scheduled') continue // 이미 보류 중이면 사유를 덮어쓰지 않습니다.
      const reason = `${why} · 정산 후 환불·반품 (주문 ${orders}건) — 금액 확인 후 보류 해제`.slice(0, 300)
      must(
        await db().from('settlements').update({ status: 'held', hold_reason: reason }).eq('id', settlementId).eq('status', 'scheduled'),
      )
    }
  } catch (error) {
    console.error('[settlement] 환불된 주문의 정산 보류 실패', { orderIds: ids, why, error })
  }
}
