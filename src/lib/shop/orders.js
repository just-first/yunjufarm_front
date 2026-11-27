import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { cancelPayment, confirmPayment, getPayment, toMethod, toPaymentStatus, TossError } from '@/lib/payments/toss.js'
import { describeCartProducts } from './cartProducts.js'
import { summarize } from './cartSummary.js'
import { currentPayment, toBuyerOrder } from './orderView.js'
import { notifyPaidOrdersLater } from '@/lib/seller/alerts.js'
import { alimtalkOrderPaid } from '@/lib/notify/orderAlimtalk.js'
import { cleanReviewImages } from '@/lib/storage/userImages.js'
import { holdSettlementsForOrders } from './settlementHold.js'

// 주문·결제 (토스페이먼츠). 흐름과 테스트 방법: docs/toss-payment.md
// 비회원 주문은 비회원 구매자 계정을 만들어 같은 함수로 처리합니다. (src/lib/shop/guestOrders.js)
//
// 1) 주문서 제출 → createOrder: 가격·재고·배송비를 서버가 다시 계산해 주문을 '결제 대기(pending)'로 만듭니다.
//    order_groups.id가 토스 orderId입니다. 판매자마다 orders 한 줄, 상품마다 order_items 한 줄.
// 2) 토스 결제창 → successUrl → confirmOrderPayment: 금액을 확인하고 재고를 뺀 뒤 승인 API를 부릅니다.
//    승인이 실패하면 뺀 재고를 되돌립니다. 같은 paymentKey로 다시 와도(새로고침) 한 번만 처리합니다.
//    가상계좌는 승인 후 '입금 대기'로 남고(재고는 잡아 둠), 입금·만료는 웹훅(syncPaymentFromWebhook)이 반영합니다.
// 3) 취소·반품: 구매자 취소(cancelMyOrder) · 반품 신청(requestReturn). 관리자 처리는 src/lib/admin/orders.js
//
// 결제하지 않고 떠난 주문(결제 시도가 없거나 승인 실패)은 pending으로 남고 어느 목록에도 보이지 않습니다.

export const PROVIDER = 'toss'
const MAX_QTY = 999

const fail = (error, status = 400) => ({ error, status })
const TOSS_FAILED = '결제 승인을 받지 못했어요. 잠시 뒤 다시 시도하거나 다른 결제 수단을 이용해 주세요.'

const GROUP_SELECT =
  '*, orders(*, order_items(*, products(slug)), shipments(*), refunds(*)), payments(*)'

const newOrderId = () => {
  const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).replaceAll('-', '')
  return `YJ${day}${crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`
}

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export async function sellerNames(ids) {
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return {}
  const rows = must(await db().from('seller_profiles').select('user_id, shop_name').in('user_id', unique))
  return Object.fromEntries(rows.map((r) => [r.user_id, r.shop_name]))
}

export async function loadGroup(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null
  return must(await db().from('order_groups').select(GROUP_SELECT).eq('id', id).maybeSingle())
}

// ---------------------------------------------------------------------------
// 1) 주문 만들기
// ---------------------------------------------------------------------------

/**
 * @param {string} userId
 * @param {{ items: {productId: string, option: string, qty: number}[], receiver: object, expectedTotal?: number }} body
 * @returns {Promise<{ orderId: string, amount: number, orderName: string } | { error: string, status: number }>}
 */
export async function createOrder(userId, body) {
  const items = Array.isArray(body?.items) ? body.items.slice(0, 50) : []
  const parsed = items.map((it) => ({
    productId: clean(it?.productId, 100),
    option: clean(it?.option, 100),
    qty: Number(it?.qty),
  }))
  if (!parsed.length || parsed.some((it) => !it.productId || !it.option || !Number.isInteger(it.qty) || it.qty < 1 || it.qty > MAX_QTY)) {
    return fail('주문할 상품이 올바르지 않아요.')
  }

  const r = body?.receiver ?? {}
  const receiver = {
    recipient: clean(r.name, 30),
    phone: clean(r.phone, 20),
    postcode: clean(r.postcode, 10),
    address1: clean(r.address, 200),
    address2: clean(r.detail, 100),
    memo: clean(r.memo, 200),
  }
  if (!receiver.recipient || !receiver.address1 || !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(receiver.phone)) {
    return fail('받는 분 정보를 확인해 주세요.')
  }

  const products = await describeCartProducts(parsed.map((it) => it.productId))
  const summary = summarize(parsed, products)
  if (summary.lines.some((l) => l.unavailable || l.soldOut || !l.unitPrice)) {
    return fail('판매가 끝났거나 품절된 상품이 있어요. 장바구니를 확인해 주세요.', 409)
  }
  // 같은 상품을 여러 줄(같은 단위를 나눠 담거나 단위만 바꿔 담기)로 보내 구매 제한·재고를 넘지 못하게 합해서 봅니다.
  //   재고는 상품+단위별 합계, 구매 제한(maxQty)은 상품별 합계로 비교합니다.
  const sumQty = (match) => summary.lines.filter(match).reduce((sum, l) => sum + l.qty, 0)
  for (const l of summary.lines) {
    // l.stock = min(단위 재고, 구매 제한)
    if (sumQty((x) => x.product.uuid === l.product.uuid && x.option === l.option) > l.stock) {
      return fail(`${l.product.name}은(는) 최대 ${l.stock}개까지 주문할 수 있어요.`, 409)
    }
    const limit = l.product.maxQty
    if (limit != null && sumQty((x) => x.product.uuid === l.product.uuid) > limit) {
      return fail(`${l.product.name}은(는) 한 번에 최대 ${limit}개까지 주문할 수 있어요.`, 409)
    }
  }
  if (body.expectedTotal != null && Number(body.expectedTotal) !== summary.total) {
    return fail('가격이나 배송비가 바뀌었어요. 화면을 새로고침한 뒤 다시 주문해 주세요.', 409)
  }

  const taxTypes = await productTaxTypes(summary.lines.map((l) => l.product.uuid))
  const id = newOrderId()
  must(
    await db().from('order_groups').insert({
      id,
      buyer_id: userId,
      total_amount: summary.total,
      total_shipping_fee: summary.shipping,
      address_snapshot: receiver,
    }),
  )

  try {
    for (const g of summary.groups.filter((g) => g.subtotal > 0)) {
      const order = must(
        await db()
          .from('orders')
          .insert({ group_id: id, seller_id: g.id, amount: g.subtotal, shipping_fee: g.shipping, status: 'pending' })
          .select('id')
          .single(),
      )
      must(
        await db()
          .from('order_items')
          .insert(
            g.lines.map((l) => ({
              order_id: order.id,
              product_id: l.product.uuid,
              option_id: l.product.options.find((o) => o.label === l.option)?.id ?? null,
              product_name: l.product.name,
              option_label: l.option,
              unit_price: l.unitPrice,
              qty: l.qty,
              // 상품명·가격처럼 주문 시점의 부가세 구분을 고정합니다. 미지정이면 칸을 비워 둡니다.
              ...(taxTypes.get(l.product.uuid) && { tax_type: taxTypes.get(l.product.uuid) }),
            })),
          ),
      )
    }
  } catch (error) {
    // 반쯤 만들어진 주문은 지웁니다. (orders·order_items는 cascade)
    await db().from('order_groups').delete().eq('id', id)
    throw error
  }

  const first = summary.lines[0].product.name
  const orderName = (summary.lines.length > 1 ? `${first} 외 ${summary.lines.length - 1}건` : first).slice(0, 100)
  return { orderId: id, amount: summary.total, orderName }
}

// ---------------------------------------------------------------------------
// 재고
// ---------------------------------------------------------------------------

const orderItems = (group, orderIds) =>
  group.orders.filter((o) => !orderIds || orderIds.includes(o.id)).flatMap((o) => o.order_items ?? [])

async function restoreItems(items) {
  for (const it of items) {
    if (!it.option_id) continue
    const { error } = await db().rpc('restore_stock', { p_option_id: it.option_id, p_qty: it.qty })
    if (error) console.error('[orders] 재고를 되돌리지 못했습니다', it.option_id, error.message)
  }
}

/** 재고를 뺍니다. 하나라도 모자라면 이미 뺀 것을 되돌리고 false */
async function takeStock(items) {
  const taken = []
  for (const it of items) {
    if (!it.option_id) {
      await restoreItems(taken)
      return false
    }
    const { error } = await db().rpc('decrement_stock', { p_option_id: it.option_id, p_qty: it.qty })
    if (error) {
      await restoreItems(taken)
      if (error.code === 'P0001') return false
      throw new Error(`Supabase: ${error.message}`)
    }
    taken.push(it)
  }
  return true
}

/**
 * 판매자 주문을 취소 상태로 바꾸고, 보내기 전이던 주문의 재고를 되돌립니다.
 * 이미 취소된 주문은 건너뛰므로 여러 번 불러도 재고가 두 번 돌아오지 않습니다.
 * @returns {Promise<string[]>} 이번에 취소된 주문 id
 */
export async function releaseOrders(group, orderIds) {
  if (!orderIds.length) return []
  const changed = must(
    await db()
      .from('orders')
      .update({ status: 'cancelled' })
      .in('id', orderIds)
      .in('status', ['pending', 'paid', 'preparing'])
      .select('id'),
  ).map((r) => r.id)
  await restoreItems(orderItems(group, changed))
  return changed
}

/**
 * 결제 행을 지금 상태가 from 중 하나일 때만 patch로 바꿉니다. 바꿨으면 true.
 * 승인 실패 처리·웹훅(ABORTED/CANCELED)·재확인 작업이 동시에 와도 한쪽만 재고를 되돌리게 하는 열쇠입니다.
 */
async function claimPayment(paymentId, from, patch) {
  const rows = must(await db().from('payments').update(patch).eq('id', paymentId).in('status', from).select('id'))
  return rows.length > 0
}

/**
 * 승인받지 못한 결제(아직 'ready')를 실패로 닫고, 승인 전에 잡아 둔 재고를 되돌립니다.
 * 주문은 결제 대기로 남고, 예약 작업의 '결제 대기 만료'가 나중에 취소합니다. (재고는 여기서 이미 돌려줌)
 * @returns {Promise<boolean>} 이번에 닫았으면 true (이미 다른 곳에서 닫았으면 false, 재고도 건드리지 않음)
 */
async function failHeldPayment(group, payment, code, message) {
  const claimed = await claimPayment(payment.id, ['ready'], { status: 'failed', raw: { code, message } })
  if (claimed) await restoreItems(orderItems(group, group.orders.filter((o) => o.status !== 'cancelled').map((o) => o.id)))
  return claimed
}

/**
 * 상품별 부가세 구분(products.tax_type). 미지정 상품은 빠집니다.
 * 0033을 적용하기 전 DB에는 칸이 없어 조회가 실패하는데, 그때도 주문은 받아야 하므로 빈 값으로 둡니다.
 * @param {string[]} ids 상품 uuid
 * @returns {Promise<Map<string, 'taxable' | 'tax_free'>>}
 */
async function productTaxTypes(ids) {
  const { data, error } = await db().from('products').select('id, tax_type').in('id', [...new Set(ids)])
  if (error) {
    console.warn('[orders] 부가세 구분을 읽지 못해 비워 둡니다:', error.message)
    return new Map()
  }
  return new Map(data.filter((p) => p.tax_type).map((p) => [p.id, p.tax_type]))
}

// ---------------------------------------------------------------------------
// 2) 결제 승인 · 토스 상태 반영
// ---------------------------------------------------------------------------

const paymentPatch = (toss) => {
  const status = toPaymentStatus(toss.status)
  const cancels = toss.cancels ?? []
  return {
    status,
    method: toMethod(toss.method),
    raw: toss,
    receipt_url: toss.receipt?.url ?? null,
    balance_amount: toss.balanceAmount ?? null,
    ...(toss.status === 'DONE' || toss.status === 'PARTIAL_CANCELED' ? { paid_at: toss.approvedAt ?? new Date().toISOString() } : {}),
    ...(cancels.length ? { cancelled_at: cancels[cancels.length - 1].canceledAt } : {}),
  }
}

const doneRefunds = (o) => (o.refunds ?? []).filter((r) => r.status === 'done').reduce((s, r) => s + r.amount, 0)
const newestFirst = (a, b) => (a.created_at < b.created_at ? 1 : -1)
const HELD_STOCK = ['ready', 'paid', 'partial_cancelled']
const APPROVED = ['DONE', 'WAITING_FOR_DEPOSIT']
/** 토스에서 끝내 승인되지 않은 결제 상태 (다시 승인될 수 없음) */
const FINAL_FAIL = ['ABORTED', 'EXPIRED', 'CANCELED']
const BEFORE_SHIPPING = ['pending', 'paid', 'preparing']
const AFTER_SHIPPING = ['shipping', 'delivered', 'confirmed', 'refund_requested', 'disputed']

/**
 * 토스 결제 상태를 DB에 반영합니다. 승인 직후·승인 새로고침·웹훅·관리자 '다시 확인'이 같이 씁니다.
 * 주문을 먼저 맞추고 결제 행은 마지막에 저장합니다. 중간에 실패해도 다시 부르면 남은 것만 이어서 맞춥니다.
 * (주문 쪽은 모두 '지금 상태가 이럴 때만' 바꾸므로 여러 번 불러도 재고·환불이 두 번 반영되지 않습니다.)
 * @param {object} group loadGroup 결과
 * @param {object} payment payments 행
 * @param {object} toss 토스 결제 객체
 */
export async function applyTossPayment(group, payment, toss) {
  const live = group.orders.filter((o) => o.status !== 'cancelled')
  if (toss.status === 'DONE' || toss.status === 'PARTIAL_CANCELED') {
    // 실패로 닫아 재고를 돌려준 뒤에 토스에서 승인된 경우(드묾): 재고를 다시 잡습니다. 결제 행을 먼저 차지해 한 번만 잡습니다.
    if (payment.status === 'failed' && (await claimPayment(payment.id, ['failed'], { status: 'ready' }))) {
      const pending = group.orders.filter((o) => o.status === 'pending').map((o) => o.id)
      if (!(await takeStock(orderItems(group, pending)))) {
        console.error('[orders] 실패로 닫은 뒤 승인된 결제의 재고를 다시 잡지 못했습니다. 재고를 확인하세요.', group.id)
      }
      if (pending.length < group.orders.length) {
        console.error('[orders] 승인된 결제의 일부 주문이 이미 취소돼 있습니다. 환불이 필요한지 확인하세요.', group.id)
      }
    }
    const paid = must(await db().from('orders').update({ status: 'paid' }).eq('group_id', group.id).eq('status', 'pending').select('id'))
    notifyPaidOrdersLater(paid.map((o) => o.id)) // 판매자 새 주문 알림 (응답 뒤에 보내고, 실패해도 결제에는 영향 없음)
    alimtalkOrderPaid(group, paid.map((o) => o.id)) // 구매자 '주문 접수' 알림톡 (키·템플릿이 있을 때만)
  } else if (toss.status === 'CANCELED' && payment.status !== 'failed') {
    // 전액 취소: 상점관리자에서 직접 환불했거나 입금 전 가상계좌를 취소한 경우.
    // 앱에서 취소한 주문은 이미 cancelled라 건너뜁니다.
    // 결제 대기(pending) 주문은 결제 행을 차지했을 때만 풀어 줍니다. 승인 실패 처리가 먼저 재고를 돌려줬으면 건너뜁니다.
    const before = live.filter((o) => BEFORE_SHIPPING.includes(o.status))
    const ownPending =
      before.some((o) => o.status === 'pending') && (await claimPayment(payment.id, HELD_STOCK, { status: 'cancelled' }))
    const released = await releaseOrders(group, before.filter((o) => o.status !== 'pending' || ownPending).map((o) => o.id))
    // 결제 완료·준비 중이던 주문을 여기서 취소했으면 환불 기록을 남깁니다. (앱 취소와 겹치면 먼저 취소한 쪽만 기록)
    const last = toss.cancels?.[toss.cancels.length - 1]
    const why = last?.cancelReason ? `토스페이먼츠에서 취소 · ${last.cancelReason}`.slice(0, 200) : '토스페이먼츠에서 취소'
    const rows = before
      .filter((o) => o.status !== 'pending' && released.includes(o.id))
      .map((o) => refundRows([o], payment, { kind: 'cancel', reason: why, by: null, amount: o.amount + o.shipping_fee - doneRefunds(o) })[0])
      .filter((r) => r.amount > 0)
    if (rows.length) must(await db().from('refunds').insert(rows))
    await closeRefundedOrders(live.filter((o) => AFTER_SHIPPING.includes(o.status)), payment, toss)
  } else if (toss.status === 'EXPIRED' || toss.status === 'ABORTED') {
    // 가상계좌 입금 기한이 지났거나 결제가 중단된 경우. 결제 행을 차지한 쪽만 재고를 되돌립니다. (승인 실패 처리와 겹쳐도 한 번만)
    if (await claimPayment(payment.id, HELD_STOCK, { status: 'failed' })) await releaseOrders(group, live.map((o) => o.id))
  }
  must(await db().from('payments').update(paymentPatch(toss)).eq('id', payment.id))
  await saveCashReceipt(payment.id, toss)
}

/**
 * 현금영수증 종류·금액을 따로 저장합니다(부가세 신고 자료). 원본은 payments.raw에도 있어 나중에 다시 채울 수 있으므로,
 * 0033 적용 전이라 칸이 없거나 저장이 실패해도 결제 처리는 막지 않습니다.
 */
async function saveCashReceipt(paymentId, toss) {
  const receipt = toss.cashReceipt
  if (!receipt?.type) return
  const { error } = await db()
    .from('payments')
    .update({ cash_receipt_type: receipt.type, cash_receipt_amount: receipt.amount ?? null })
    .eq('id', paymentId)
  if (error) console.warn('[orders] 현금영수증 정보를 저장하지 못했어요:', error.message)
}

/**
 * 토스에서 전액 취소됐는데 이미 보낸 주문(배송 중 ~ 반품·분쟁): 남은 금액을 환불 완료로 남기고 '취소'로 닫습니다.
 * 보낸 상품이라 재고는 되돌리지 않습니다. 상태를 먼저 바꿔 차지하므로 관리자 환불 처리와 겹쳐도 한쪽만 기록합니다.
 */
async function closeRefundedOrders(orders, payment, toss) {
  if (!orders.length) return
  const now = new Date().toISOString()
  const last = toss.cancels?.[toss.cancels.length - 1]
  const reason = last?.cancelReason ? `토스페이먼츠에서 환불 · ${last.cancelReason}` : '토스페이먼츠에서 환불'
  const closed = []
  for (const o of orders) {
    const claimed = must(await db().from('orders').update({ status: 'cancelled' }).eq('id', o.id).eq('status', o.status).select('id'))
    if (!claimed.length) continue
    closed.push(o.id)
    const remaining = o.amount + o.shipping_fee - doneRefunds(o)
    const requested = (o.refunds ?? []).filter((r) => r.status === 'requested').sort(newestFirst)
    // 반품 신청이 있으면 가장 최근 신청을 환불 완료로, 나머지는 함께 닫습니다.
    const useRequest = remaining > 0 && requested.length > 0
    if (useRequest) {
      must(
        await db()
          .from('refunds')
          .update({ status: 'done', amount: remaining, processed_at: now })
          .eq('id', requested[0].id)
          .eq('status', 'requested'),
      )
    } else if (remaining > 0) {
      must(
        await db()
          .from('refunds')
          .insert({ order_id: o.id, payment_id: payment.id, amount: remaining, reason, kind: 'refund', status: 'done', processed_at: now }),
      )
    }
    const rest = (useRequest ? requested.slice(1) : requested).map((r) => r.id)
    if (rest.length) {
      must(
        await db()
          .from('refunds')
          .update({ status: 'rejected', reject_reason: '토스페이먼츠 환불로 함께 처리됨', processed_at: now })
          .in('id', rest)
          .eq('status', 'requested'),
      )
    }
    must(
      await db()
        .from('disputes')
        .update({ status: 'resolved', resolution: `${reason} ${Math.max(0, remaining).toLocaleString('ko-KR')}원`, resolved_at: now })
        .eq('order_id', o.id)
        .neq('status', 'resolved'),
    )
  }
  // 이미 정산에 들어간 주문이면 지급 전 정산을 보류합니다.
  await holdSettlementsForOrders(closed, '토스페이먼츠에서 전액 환불')
}

const confirmed = (group) => ({ orderId: group.id })

/**
 * successUrl에서 받은 값으로 결제를 승인합니다.
 * @returns {Promise<{ orderId: string } | { error: string, status: number, code?: string }>}
 */
export async function confirmOrderPayment(userId, { paymentKey, orderId, amount }) {
  if (typeof paymentKey !== 'string' || !paymentKey || paymentKey.length > 200) return fail('결제 정보가 올바르지 않아요.')
  const group = await loadGroup(orderId)
  if (!group || group.buyer_id !== userId) return fail('주문을 찾을 수 없어요.', 404)
  if (Number(amount) !== group.total_amount) return fail('결제 금액이 주문 금액과 달라요. 다시 주문해 주세요.')

  const same = group.payments.find((p) => p.provider_tx_id === paymentKey)
  if (same) {
    // 같은 결제로 다시 온 경우(새로고침·재시도). 지난번 반영이 중간에 끊겼으면 여기서 이어서 맞춥니다.
    if (same.status === 'failed') return fail(TOSS_FAILED, 400)
    if (same.status === 'ready' && !same.raw?.status) {
      // 승인 결과를 저장하기 전에 끊겼거나 아직 처리 중: 토스에서 승인됐을 때만 이어서 반영합니다.
      const toss = await getPayment(paymentKey).catch(() => null)
      const approved =
        toss &&
        toss.orderId === group.id &&
        toss.totalAmount === group.total_amount &&
        ['DONE', 'WAITING_FOR_DEPOSIT'].includes(toss.status)
      if (!approved) return fail('결제를 처리하고 있어요. 잠시 뒤 주문 내역을 확인해 주세요.', 409)
      await applyTossPayment(group, same, toss)
    } else if (['paid', 'partial_cancelled'].includes(same.status) && same.raw?.status && group.orders.some((o) => o.status === 'pending')) {
      // 결제는 저장됐는데 주문 상태 저장이 실패했던 경우
      await applyTossPayment(group, same, same.raw)
    }
    return confirmed(group)
  }
  if (group.payments.some((p) => p.status !== 'failed')) return fail('이미 결제한 주문이에요.', 409)
  if (group.orders.some((o) => o.status !== 'pending')) return fail('결제할 수 없는 주문이에요.', 409)

  // 결제 행을 먼저 만들어 같은 결제가 동시에 두 번 승인되지 않게 합니다. (provider, provider_tx_id) unique
  const { data: payment, error } = await db()
    .from('payments')
    .insert({ group_id: group.id, provider: PROVIDER, provider_tx_id: paymentKey, amount: group.total_amount, status: 'ready' })
    .select('*')
    .single()
  if (error?.code === '23505') return fail('결제를 처리하고 있어요. 잠시 뒤 주문 내역을 확인해 주세요.', 409)
  must({ data: payment, error })

  const items = orderItems(group)
  let stocked
  try {
    stocked = await takeStock(items)
  } catch (error) {
    // DB 오류: takeStock이 뺀 재고는 이미 되돌렸습니다. 결제 행을 닫아 재확인 작업이 재고를 또 돌려주지 않게 합니다.
    await claimPayment(payment.id, ['ready'], { status: 'failed', raw: { code: 'STOCK_ERROR', message: error.message } }).catch(() => null)
    throw error
  }
  if (!stocked) {
    // takeStock이 이미 뺀 재고를 되돌렸으므로 여기서는 결제 행만 닫습니다.
    await claimPayment(payment.id, ['ready'], { status: 'failed', raw: { code: 'OUT_OF_STOCK', message: '재고가 부족해 결제하지 못했어요.' } })
    return fail('그사이 재고가 부족해져 결제하지 못했어요. 장바구니에서 수량을 확인해 주세요.', 409)
  }

  let toss
  try {
    toss = await confirmPayment({ paymentKey, orderId: group.id, amount: group.total_amount })
  } catch (err) {
    // 응답을 못 받았거나(네트워크 오류·시간 초과·토스 5xx) 이미 처리된 결제면 승인 여부를 알 수 없으니 실제 상태를 다시 물어봅니다.
    // 토스가 4xx로 거절한 경우(카드 한도·잔액 부족 등)만 확실한 실패입니다. (키가 없는 설정 오류 NO_SECRET_KEY도 확실한 실패)
    const unsure =
      !(err instanceof TossError) ||
      err.code === 'ALREADY_PROCESSED_PAYMENT' ||
      (err.status >= 500 && err.code !== 'NO_SECRET_KEY') ||
      err.status === 408 ||
      err.status === 429
    if (unsure) toss = await getPayment(paymentKey).catch(() => null)
    if (!toss || !APPROVED.includes(toss.status)) {
      // 토스 오류 문장에는 서버 IP 같은 내부 정보가 들어 있을 수 있어(예: '요청 IP: …') 손님에게는 일반 문구만 보냅니다.
      // 자세한 내용은 서버 로그와 payments.raw에만 남깁니다.
      const code = err.code ?? 'UNKNOWN'
      const detail = err instanceof TossError ? err.message : '결제 서버에 연결하지 못했어요.'
      console.error('[orders] 토스 결제 승인 실패', group.id, code, detail, unsure ? `(다시 조회한 토스 상태: ${toss?.status ?? '조회 실패'})` : '')
      if (!unsure || FINAL_FAIL.includes(toss?.status)) {
        await failHeldPayment(group, payment, code, detail)
        return { ...fail(TOSS_FAILED, 400), code: err.code }
      }
      // 승인됐는지 아직 모름: 재고를 잡은 채 결제 대기로 둡니다. 웹훅·새로고침·예약 작업(recheckStuckPayments)이 실제 결과로 정리합니다.
      // raw에 status를 넣지 않아야 새로고침 때 토스에 다시 물어봅니다.
      must(await db().from('payments').update({ raw: { code, message: detail, uncertain: true } }).eq('id', payment.id).eq('status', 'ready'))
      return fail('결제 결과를 확인하고 있어요. 잠시 뒤 주문 내역을 확인해 주세요.', 409)
    }
  }

  if (toss.orderId !== group.id || toss.totalAmount !== group.total_amount) {
    // 일어나면 안 되는 일: 다른 주문의 결제. 승인된 결제는 바로 취소합니다.
    await cancelPayment(paymentKey, { reason: '주문 정보 불일치' }).catch(() => null)
    await failHeldPayment(group, payment, 'MISMATCH', '주문 정보가 맞지 않아 결제를 취소했어요.')
    return fail('주문 정보가 맞지 않아 결제를 취소했어요.', 400)
  }

  await applyTossPayment(group, payment, toss)
  return confirmed(group)
}

/**
 * 토스 웹훅. 본문은 믿지 않고 저장해 둔 paymentKey로 결제를 다시 조회해 반영합니다.
 * PAYMENT_STATUS_CHANGED({ data: { orderId, paymentKey } })와 가상계좌 DEPOSIT_CALLBACK({ orderId })을 모두 받습니다.
 */
export async function syncPaymentFromWebhook(body) {
  const orderId = body?.data?.orderId ?? body?.orderId
  const group = await loadGroup(orderId)
  if (!group) return { ok: false }
  const key = body?.data?.paymentKey
  const payment = (key && group.payments.find((p) => p.provider_tx_id === key)) || currentPayment(group.payments)
  if (!payment?.provider_tx_id) return { ok: false }
  const toss = await getPayment(payment.provider_tx_id)
  await applyTossPayment(group, payment, toss)
  return { ok: true }
}

/** 관리자 '토스에서 다시 확인' */
export async function resyncPayment(paymentId) {
  const row = must(await db().from('payments').select('*').eq('id', paymentId).maybeSingle())
  if (!row?.provider_tx_id) return fail('결제를 찾을 수 없어요.', 404)
  const group = await loadGroup(row.group_id)
  const toss = await getPayment(row.provider_tx_id)
  await applyTossPayment(group, row, toss)
  return { ok: true }
}

/**
 * 승인 결과를 모른 채 남은 결제(상태 'ready'인데 토스 응답이 저장되지 않음)를 토스에 다시 물어 정리합니다.
 * 예약 작업(src/lib/shop/orderJobs.js)이 부릅니다. 승인 응답이 끊겼거나 서버가 중간에 멈춘 경우입니다.
 * 토스는 결제창 인증 뒤 10분 안에 승인하지 않으면 승인할 수 없으므로, 15분이 지나도 READY·IN_PROGRESS면 실패로 닫고 재고를 돌려줍니다.
 * 가상계좌 입금 대기(토스 응답이 저장된 'ready')는 건드리지 않습니다.
 */
export async function recheckStuckPayments() {
  const rows = must(
    await db()
      .from('payments')
      .select('*')
      .eq('provider', PROVIDER)
      .eq('status', 'ready')
      .is('raw->>status', null)
      .lt('created_at', new Date(Date.now() - 15 * 6e4).toISOString())
      .order('created_at')
      .limit(100),
  )
  const result = { checked: 0, failed: 0, applied: 0 }
  for (const row of rows) {
    if (row.raw?.status || !row.provider_tx_id) continue
    const group = await loadGroup(row.group_id)
    if (!group) continue
    result.checked++
    let toss
    try {
      toss = await getPayment(row.provider_tx_id)
    } catch (err) {
      // 토스에 없는 결제면 승인되지 않은 것. 그 밖의 오류(네트워크 등)는 다음 번에 다시 봅니다.
      if (err instanceof TossError && err.status === 404) {
        if (await failHeldPayment(group, row, err.code, '토스에 결제가 없어 실패로 닫았어요.')) result.failed++
      } else {
        console.error('[orders] 결제 재확인 조회 실패', row.id, err?.code ?? '', err?.message)
      }
      continue
    }
    if (toss.orderId !== group.id || toss.totalAmount !== group.total_amount) {
      console.error('[orders] 결제 재확인: 주문 정보가 맞지 않아 건너뜁니다. 직접 확인하세요.', row.id, toss.orderId)
      continue
    }
    if (toss.status === 'READY' || toss.status === 'IN_PROGRESS') {
      if (await failHeldPayment(group, row, 'NOT_CONFIRMED', '승인 결과를 받지 못한 채 승인 가능 시간이 지났어요.')) result.failed++
      continue
    }
    await applyTossPayment(group, row, toss)
    result.applied++
  }
  return result
}

// ---------------------------------------------------------------------------
// 구매자 화면
// ---------------------------------------------------------------------------

/** 결제를 시도한 적이 있는(승인 실패만 있는 주문 제외) 주문 묶음 */
const visible = (g) => g.payments.some((p) => p.status !== 'failed')

export async function listMyOrders(userId) {
  const groups = must(
    await db()
      .from('order_groups')
      .select(GROUP_SELECT)
      .eq('buyer_id', userId)
      .order('ordered_at', { ascending: false })
      .limit(100),
  ).filter(visible)
  const names = await sellerNames(groups.flatMap((g) => g.orders.map((o) => o.seller_id)))
  return groups.map((g) => toBuyerOrder(g, names))
}

export async function getMyOrder(userId, id) {
  const group = await loadGroup(id)
  if (!group || group.buyer_id !== userId || !visible(group)) return null
  const names = await sellerNames(group.orders.map((o) => o.seller_id))
  return toBuyerOrder(group, names)
}

// ---------------------------------------------------------------------------
// 3) 취소 · 반품 (구매자)
// ---------------------------------------------------------------------------

/**
 * 토스 결제를 취소(전액·부분)하고 DB에 반영합니다. 관리자 처리도 이 함수를 씁니다.
 * @param {number|null} amount null이면 남은 금액 전부
 */
export async function cancelTossPayment(group, payment, { reason, amount = null, key }) {
  const toss = await cancelPayment(payment.provider_tx_id, { reason, amount, idempotencyKey: key })
  must(await db().from('payments').update(paymentPatch(toss)).eq('id', payment.id))
  await saveCashReceipt(payment.id, toss)
  return toss
}

const refundRows = (orders, payment, { kind, reason, by, status = 'done', amount }) =>
  orders.map((o) => ({
    order_id: o.id,
    payment_id: payment.id,
    amount: amount ?? o.amount + o.shipping_fee,
    reason,
    kind,
    status,
    requested_by: by,
    ...(status === 'done' && { processed_by: by, processed_at: new Date().toISOString() }),
  }))

/** 보내기 전(입금 대기·결제 완료) 주문 전체 취소 */
export async function cancelMyOrder(userId, groupId, reason) {
  const group = await loadGroup(groupId)
  if (!group || group.buyer_id !== userId) return fail('주문을 찾을 수 없어요.', 404)
  const payment = currentPayment(group.payments)
  const live = group.orders.filter((o) => o.status !== 'cancelled')
  if (!payment || !['ready', 'paid'].includes(payment.status) || !live.length) return fail('취소할 수 없는 주문이에요.', 409)
  if (live.some((o) => !['pending', 'paid'].includes(o.status))) {
    return fail('생산자가 이미 상품을 준비하고 있어요. 1:1 문의로 취소를 요청해 주세요.', 409)
  }
  if (payment.method === 'vbank' && payment.status === 'paid') {
    return fail('가상계좌로 입금한 주문은 환불받을 계좌가 필요해요. 1:1 문의로 계좌를 알려 주시면 취소해 드려요.', 409)
  }

  const why = clean(reason, 100) || '구매자 취소'
  try {
    await cancelTossPayment(group, payment, { reason: why, key: `cancel-${group.id}` })
  } catch (err) {
    if (err instanceof TossError) {
      console.error('[orders] 토스 결제 취소 실패', group.id, err.code, err.message)
      return fail('결제를 취소하지 못했어요. 잠시 뒤 다시 시도하거나 고객센터로 문의해 주세요.', 400)
    }
    throw err
  }
  // 두 번 눌렀거나 웹훅이 먼저 취소한 경우 환불 기록이 겹치지 않게, 이번에 실제로 취소한 주문만 기록합니다.
  const released = await releaseOrders(group, live.map((o) => o.id))
  const mine = live.filter((o) => released.includes(o.id))
  if (payment.status === 'paid' && mine.length) {
    must(await db().from('refunds').insert(refundRows(mine, payment, { kind: 'cancel', reason: why, by: userId })))
  }
  return { ok: true }
}

/**
 * 구매 확정: 받은 주문(배송 완료)을 확정합니다. 확정하면 반품 신청을 할 수 없습니다.
 * 손님이 누르지 않아도 배송 완료 뒤 설정의 '자동 구매확정' 일수가 지나면 예약 작업이 확정합니다. (src/lib/shop/orderJobs.js)
 */
export async function confirmMyOrder(userId, groupId) {
  const group = await loadGroup(groupId)
  if (!group || group.buyer_id !== userId) return fail('주문을 찾을 수 없어요.', 404)
  const targets = group.orders.filter((o) => o.status === 'delivered')
  if (!targets.length) return fail('배송 완료된 주문만 구매 확정할 수 있어요.', 409)
  must(
    await db()
      .from('orders')
      .update({ status: 'confirmed', confirmed_at: new Date().toISOString() })
      .in('id', targets.map((o) => o.id))
      .eq('status', 'delivered'),
  )
  return { ok: true }
}

/** 받은 뒤(배송 중·배송 완료) 반품 신청. 관리자가 확인하고 환불합니다. */
export async function requestReturn(userId, groupId, reason, images, want) {
  // 신선식품은 상한 부분 사진이 있어야 빨리 판단할 수 있어 사진(최대 3장, 구매 후기와 같은 버킷)을 함께 받습니다.
  const photos = cleanReviewImages(images ?? [], userId)
  if (photos.error) return fail(photos.error)
  const group = await loadGroup(groupId)
  if (!group || group.buyer_id !== userId) return fail('주문을 찾을 수 없어요.', 404)
  const payment = currentPayment(group.payments)
  const targets = group.orders.filter((o) => ['shipping', 'delivered'].includes(o.status))
  if (!payment || !targets.length) return fail('반품을 신청할 수 없는 주문이에요.', 409)

  const why = clean(reason, 200) || '반품 신청'
  // 그사이 구매 확정·취소된 주문은 빼고, 이번에 실제로 바뀐 주문만 반품 신청을 남깁니다. (두 번 눌러도 한 번만)
  const changed = must(
    await db()
      .from('orders')
      .update({ status: 'refund_requested' })
      .in('id', targets.map((o) => o.id))
      .in('status', ['shipping', 'delivered'])
      .select('id'),
  ).map((r) => r.id)
  const mine = targets.filter((o) => changed.includes(o.id))
  if (!mine.length) return fail('반품을 신청할 수 없는 주문이에요. 새로고침해 주세요.', 409)
  must(
    await db()
      .from('refunds')
      .insert(refundRows(mine, payment, { kind: want === 'exchange' ? 'exchange' : 'refund', reason: why, by: userId, status: 'requested' }).map((r) => ({ ...r, images: photos.images }))),
  )
  return { ok: true }
}

