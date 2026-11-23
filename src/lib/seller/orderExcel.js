import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { kstStamp, loadXlsx } from '@/lib/excel/sheet.js'
import { listSellerOrdersToShip, sellerOrderAction } from './orders.js'
import { buildShippingSheet, parseShippingSheet } from './orderSheet.js'

// 판매자 센터 → 주문 확인 → 엑셀로 발송 처리
//
//   1) 내려받기   shippingSheetFile()  보낼 주문(결제 완료·상품 준비 중)을 엑셀로 (송장번호 칸은 비어 있음)
//   2) 올리기     shipFromSheet()      송장번호를 적은 엑셀을 읽어 주문마다 결과를 돌려줍니다.
//                 apply: false면 확인만(저장 안 함), true면 실제로 발송 처리합니다.
//
// 발송 처리는 한 건씩 하는 버튼과 똑같이 sellerOrderAction(..., { action: 'ship' })을 주문마다 부릅니다.
// 그래서 본인 주문 확인·상태 확인·상태 변경·송장 저장(그리고 앞으로 붙을 알림)이 한 건 처리와 같습니다.

/** @returns {Promise<{ buffer: Buffer, filename: string, count: number }>} */
export async function shippingSheetFile(sellerId) {
  const orders = await listSellerOrdersToShip(sellerId)
  return { buffer: await buildShippingSheet(orders), filename: `발송할주문_${kstStamp()}.xlsx`, count: orders.length }
}

// 보낼 수 없는 상태 → 이유
const SKIP_REASON = {
  shipping: '이미 발송한 주문이에요. 송장을 고치려면 주문 화면에서 ‘송장 고치기’를 눌러 주세요.',
  delivered: '이미 발송한 주문이에요. 송장을 고치려면 주문 화면에서 ‘송장 고치기’를 눌러 주세요.',
  confirmed: '이미 구매 확정된 주문이에요.',
  refund_requested: '반품 신청 중인 주문이에요.',
  disputed: '분쟁 중인 주문이에요.',
  cancelled: '취소된 주문이에요.',
}
const NOT_MINE = '내 주문에서 이 주문번호를 찾지 못했어요. 주문번호를 고치지 말고 그대로 두세요.'

async function findOrders(sellerId, orderNos) {
  const rows = []
  for (let i = 0; i < orderNos.length; i += 200) {
    rows.push(
      ...must(
        await db()
          .from('orders')
          .select('id, group_id, status')
          .eq('seller_id', sellerId) // 본인 주문만 찾습니다. 남의 주문번호는 '찾지 못함'이 됩니다.
          .neq('status', 'pending')
          .in('group_id', orderNos.slice(i, i + 200)),
      ),
    )
  }
  const map = new Map()
  for (const r of rows) map.set(r.group_id, [...(map.get(r.group_id) ?? []), r])
  return map
}

// 주문 여러 건을 몇 건씩 나눠 처리합니다. (한꺼번에 수백 건을 부르면 DB 연결이 몰립니다)
async function eachLimited(list, limit, fn) {
  const out = new Array(list.length)
  let next = 0
  const worker = async () => {
    while (next < list.length) {
      const i = next++
      out[i] = await fn(list[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker))
  return out
}

/**
 * 송장 엑셀 올리기
 * @param {string} sellerId 로그인한 판매자 (세션에서 확인한 id)
 * @param {File} file
 * @param {{ apply: boolean }} options
 * @returns {Promise<{ error: string } | { results: object[], summary: { ready: number, done: number, failed: number, skipped: number }, notice: string | null }>}
 *   results: [{ orderNo, rows, carrier, trackingNo, result: 'ready'|'done'|'failed'|'skipped', message, item? }]
 */
export async function shipFromSheet(sellerId, file, { apply }) {
  const loaded = await loadXlsx(file)
  if (loaded.error) return loaded
  const parsed = parseShippingSheet(loaded.workbook)
  if (parsed.error) return parsed

  const found = await findOrders(sellerId, parsed.orders.map((o) => o.orderNo))
  const plan = parsed.orders.map((o) => {
    const base = { orderNo: o.orderNo, rows: o.rows, carrier: o.carrier, trackingNo: o.trackingNo }
    const matches = found.get(o.orderNo) ?? []
    if (o.error) return { ...base, result: 'failed', message: o.error }
    if (!matches.length) return { ...base, result: 'skipped', message: NOT_MINE }
    if (matches.length > 1) return { ...base, result: 'failed', message: '같은 주문번호에 내 주문이 여럿이에요. 주문 화면에서 한 건씩 처리해 주세요.' }
    const order = matches[0]
    if (!o.trackingNo) {
      // 보낼 주문인데 송장이 비었으면 '아직 안 보냄'으로, 이미 끝난 주문이면 그 이유를 보여 줍니다.
      return { ...base, result: 'skipped', message: SKIP_REASON[order.status] ?? '송장번호가 비어 있어 건너뛰었어요.' }
    }
    if (SKIP_REASON[order.status]) return { ...base, result: 'skipped', message: SKIP_REASON[order.status] }
    return { ...base, id: order.id, result: 'ready', message: '발송 처리할 수 있어요.' }
  })

  if (apply) {
    await eachLimited(plan, 4, async (p) => {
      if (p.result !== 'ready') return
      try {
        const res = await sellerOrderAction(sellerId, p.id, { action: 'ship', carrier: p.carrier, trackingNo: p.trackingNo })
        if (res.error) Object.assign(p, { result: 'failed', message: res.error })
        else Object.assign(p, { result: 'done', message: res.message, item: res.item })
      } catch (error) {
        console.error('[seller] 엑셀 발송 처리 실패', p.orderNo, error?.message)
        Object.assign(p, { result: 'failed', message: '처리하지 못했어요. 잠시 후 이 주문만 다시 시도해 주세요.' })
      }
    })
  }

  const count = (r) => plan.filter((p) => p.result === r).length
  return {
    results: plan.map(({ id: _id, ...p }) => p),
    summary: { ready: count('ready'), done: count('done'), failed: count('failed'), skipped: count('skipped') },
    notice: parsed.blankRows ? `주문번호가 빈 줄 ${parsed.blankRows}개는 건너뛰었어요.` : null,
  }
}
