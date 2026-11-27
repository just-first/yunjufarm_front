import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { fetchAll } from '@/lib/db/fetchAll.js'
import { TossError } from '@/lib/payments/toss.js'
import { cancelTossPayment, loadGroup, releaseOrders } from '@/lib/shop/orders.js'
import { currentPayment, METHOD_LABEL } from '@/lib/shop/orderView.js'
import { isSold } from '@/lib/shop/soldStatus.js'
import { averageRating } from '@/lib/catalog/rating.js'
import { canTrack } from '@/lib/shop/tracker.js'
import { alimtalkDelivered, alimtalkShipped } from '@/lib/notify/orderAlimtalk.js'
import { holdSettlementsForOrders } from '@/lib/shop/settlementHold.js'
import { PAYOUT_ACTIVE, PAYOUT_STATUS } from '@/lib/payments/payoutLabels.js'

// 관리자: 주문 관리 · 결제·수익 관리 · 정산 관리 · 대시보드 매출 통계. 전부 실제 DB(+토스 API)입니다.
// 구매자 쪽 흐름은 src/lib/shop/orders.js, 전체 설명은 docs/toss-payment.md
//
// 주문 관리의 한 줄 = 판매자 주문(orders) 한 건. 한 번 결제(order_groups)에 판매자가 여럿이면 여러 줄입니다.
// 결제 시도도 하지 않고 떠난 주문(pending + 유효한 결제 없음)은 보이지 않습니다.

const fail = (error, status = 400) => ({ error, status })
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const DAY = 86_400_000

/** KST 'YYYY-MM-DD HH:mm' */
const kst = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : null)
/** KST 'YYYY-MM-DD' */
const kstDay = (date) => new Date(date).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
/** KST 날짜 'YYYY-MM-DD'의 그날 끝(다음 날 0시, KST) */
const kstDayEnd = (day) => new Date(new Date(`${day}T00:00:00+09:00`).getTime() + DAY)

const doneRefunds = (o) => (o.refunds ?? []).filter((r) => r.status === 'done').reduce((s, r) => s + r.amount, 0)
const orderTotal = (o) => o.amount + o.shipping_fee

async function nameMap(table, key, col, ids) {
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return {}
  const rows = []
  for (let i = 0; i < unique.length; i += 200) {
    rows.push(...must(await db().from(table).select(`${key}, ${col}`).in(key, unique.slice(i, i + 200))))
  }
  return Object.fromEntries(rows.map((r) => [r[key], r[col]]))
}

// ---------------------------------------------------------------------------
// 주문 관리
// ---------------------------------------------------------------------------

const ORDER_SELECT =
  '*, order_items(product_name, option_label, qty, unit_price), shipments(*), refunds(*), disputes(*), ' +
  'order_groups!inner(id, buyer_id, ordered_at, payments(*))'

const KIND_LABEL = { cancel: '취소', refund: '환불', exchange: '교환' }

function toAdminOrder(o, { buyers, sellers, now }) {
  const payment = currentPayment(o.order_groups.payments)
  const shipment = [...(o.shipments ?? [])].sort((a, b) => ((a.shipped_at ?? '') < (b.shipped_at ?? '') ? 1 : -1))[0]
  const refunds = [...(o.refunds ?? [])].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const requested = refunds.find((r) => r.status === 'requested')
  const dispute = [...(o.disputes ?? [])].sort((a, b) => (a.opened_at < b.opened_at ? 1 : -1))[0]
  const refunded = doneRefunds(o)
  const lastHandled = refunds.find((r) => ['done', 'rejected', 'approved'].includes(r.status))
  const startedAt = payment?.paid_at ?? o.created_at
  const waiting = o.status === 'paid' || o.status === 'preparing'

  return {
    id: o.id,
    groupId: o.group_id,
    orderedAt: kst(o.order_groups.ordered_at),
    memberName: buyers[o.order_groups.buyer_id] ?? '-',
    sellerName: sellers[o.seller_id] ?? '-',
    itemsLabel: (o.order_items ?? []).map((i) => `${i.product_name}${i.option_label ? ` ${i.option_label}` : ''} ×${i.qty}`).join(', '),
    amount: o.amount,
    shippingFee: o.shipping_fee,
    total: orderTotal(o),
    status: o.status,
    payment: payment
      ? {
          method: payment.raw?.easyPay?.provider ?? METHOD_LABEL[payment.method] ?? payment.raw?.method ?? '-',
          status: payment.status,
          isVbank: payment.method === 'vbank',
          receiptUrl: payment.receipt_url,
        }
      : null,
    trackingNo: shipment?.tracking_no ? `${shipment.carrier ?? ''} ${shipment.tracking_no}`.trim() : null,
    refundedAmount: refunded || null,
    refundable: Math.max(0, orderTotal(o) - refunded),
    adminNote: lastHandled
      ? lastHandled.status === 'approved' // 적립금 보상·교환 완료 (돈 없이 닫은 신청)
        ? lastHandled.reject_reason ?? '처리 완료'
        : lastHandled.status === 'rejected'
        ? `환불 거절 · ${lastHandled.reject_reason ?? ''}`
        : `${KIND_LABEL[lastHandled.kind] ?? '환불'} ${lastHandled.amount.toLocaleString('ko-KR')}원 · ${lastHandled.reason ?? ''}`
      : null,
    delayDays: waiting ? Math.floor((now - new Date(startedAt).getTime()) / DAY) : 0,
    // 반품 신청(refunds requested) 또는 분쟁(disputes)
    dispute:
      dispute && dispute.status !== 'resolved'
        ? {
            reason: dispute.reason,
            openedAt: kst(dispute.opened_at),
            requestedAmount: dispute.requested_amount ?? orderTotal(o) - refunded,
            buyerClaim: dispute.buyer_claim,
            sellerClaim: dispute.seller_claim,
          }
        : requested
          ? {
              reason: requested.reason ?? '반품 신청',
              openedAt: kst(requested.created_at),
              requestedAmount: Math.min(requested.amount, orderTotal(o) - refunded),
              buyerClaim: requested.reason,
              sellerClaim: requested.seller_decision
                ? `${requested.seller_decision === 'agree' ? '동의' : '거절'}${requested.seller_note ? ` · ${requested.seller_note}` : ''}`
                : null,
              images: requested.images ?? [],
              kind: requested.kind === 'exchange' ? '교환' : '반품',
              returnTracking: requested.return_tracking_no
                ? `${requested.return_carrier ?? ''} ${requested.return_tracking_no}`.trim()
                : null,
            }
          : null,
  }
}

const shown = (o) => o.status !== 'pending' || o.order_groups.payments.some((p) => p.status === 'ready' || p.status === 'paid')

async function mapOrders(rows) {
  const [buyers, sellers] = await Promise.all([
    nameMap('profiles', 'id', 'name', rows.map((o) => o.order_groups.buyer_id)),
    nameMap('seller_profiles', 'user_id', 'shop_name', rows.map((o) => o.seller_id)),
  ])
  const now = Date.now()
  return rows.map((o) => toAdminOrder(o, { buyers, sellers, now }))
}

/** 목록에 늘 보이는 최근 주문 수. 이보다 오래된 주문은 처리할 일이 남은 것만 함께 보입니다. */
export const ADMIN_ORDERS_RECENT = 500
// 오래됐어도 관리자가 처리해야 하는 상태 (발송 전·배송 중·반품·분쟁)
const OPEN_STATUSES = ['paid', 'preparing', 'shipping', 'refund_requested', 'disputed']

export async function listAdminOrders() {
  const [recent, open] = await Promise.all([
    db().from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(ADMIN_ORDERS_RECENT).then(must),
    fetchAll(() => db().from('orders').select(ORDER_SELECT).in('status', OPEN_STATUSES).order('created_at', { ascending: false }).order('id')),
  ])
  const byId = new Map([...recent, ...open].map((o) => [o.id, o]))
  const rows = [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  return mapOrders(rows.filter(shown))
}

/**
 * 주문 목록 엑셀용: 주문일(KST) 기간·상태로 거른 주문 전부 (src/lib/admin/orderExcel.js)
 * @param {{ from: string, to: string, statuses: string[] | null }} filter from·to는 'YYYY-MM-DD'(KST, 둘 다 포함), statuses가 null이면 전체
 * @param {number} max 최대 건수
 */
export async function listAdminOrdersForExport({ from, to, statuses }, max) {
  const rows = []
  const PAGE = 1000 // Supabase가 한 번에 돌려주는 최대 줄 수
  while (rows.length < max) {
    let query = db()
      .from('orders')
      .select(ORDER_SELECT)
      .gte('order_groups.ordered_at', new Date(`${from}T00:00:00+09:00`).toISOString())
      .lt('order_groups.ordered_at', kstDayEnd(to).toISOString())
    if (statuses) query = query.in('status', statuses)
    const page = must(await query.order('created_at', { ascending: true }).order('id').range(rows.length, rows.length + PAGE - 1))
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return mapOrders(rows.slice(0, max).filter(shown))
}

async function loadAdminOrder(id) {
  const row = must(await db().from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle())
  return row ? (await mapOrders([row]))[0] : null
}

/**
 * 반품·분쟁 신청을 돈 없이 닫습니다 (적립금 보상·교환 완료). 주문은 '배송 완료'로 돌리고,
 * 신청(refunds)은 'approved' + 처리 내용, 열린 분쟁은 해결로 남깁니다.
 * 주문 상태를 조건부로 바꿔 동시에 두 번 처리되지 않게 합니다.
 */
async function closeClaim(order, label, adminId, now) {
  const changed = must(
    await db().from('orders').update({ status: 'delivered' }).eq('id', order.id).in('status', ['refund_requested', 'disputed']).select('id'),
  )
  if (!changed.length) return fail('반품·분쟁 중인 주문이 아닙니다. 새로고침해 주세요.', 409)
  must(
    await db()
      .from('refunds')
      .update({ status: 'approved', reject_reason: label, processed_by: adminId, processed_at: now })
      .eq('order_id', order.id)
      .eq('status', 'requested'),
  )
  must(
    await db()
      .from('disputes')
      .update({ status: 'resolved', resolution: label, resolved_by: adminId, resolved_at: now })
      .eq('order_id', order.id)
      .neq('status', 'resolved'),
  )
  return { ok: true }
}

/**
 * 관리자 주문 처리
 *   ship    { carrier, trackingNo }   결제 완료·준비 중 → 배송 중(택배 조회 키 있음) 또는 배송 완료(없음)
 *   deliver                           배송 중 → 배송 완료 (예전에 '배송 중'으로 남은 주문용)
 *   cancel  { reason }                보내기 전 주문 취소 + 이 판매자 몫만 토스 부분 취소, 재고 복구
 *   refund  { amount, note }          반품·분쟁 환불(전액·부분). 전액이면 '취소', 부분이면 '배송 완료'로 닫습니다
 *   reject  { note }                  반품·분쟁 거절 → '배송 완료'
 * @returns {Promise<{ item: object, message: string } | { error: string, status: number }>}
 */
export async function adminOrderAction(id, body, adminId) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return fail('주문을 찾을 수 없습니다.', 404)
  const order = must(await db().from('orders').select('*, refunds(*), disputes(*)').eq('id', id).maybeSingle())
  if (!order) return fail('주문을 찾을 수 없습니다.', 404)
  const now = new Date().toISOString()
  let message

  switch (body?.action) {
    case 'ship': {
      const trackingNo = clean(body.trackingNo, 50)
      const carrier = clean(body.carrier, 30) || null
      if (!trackingNo) return fail('송장번호를 입력하세요.')
      if (!['paid', 'preparing'].includes(order.status)) return fail('결제 완료·준비 중인 주문만 발송 처리할 수 있습니다.', 409)
      // 택배 조회 키(TRACKER_DELIVERY_*)가 있고 조회되는 택배사면 '배송 중'으로 두고, 택배사 기록이 배달 완료일 때
      // 예약 작업·손님 조회가 '배송 완료'로 바꿉니다. (src/lib/shop/deliveryCheck.js)
      // 키가 없으면 예전처럼 발송 = 배송 완료로 봅니다. (구매 후기·구매 확정이 바로 열립니다)
      const tracked = canTrack(carrier)
      const changed = must(
        await db()
          .from('orders')
          .update({ status: tracked ? 'shipping' : 'delivered' })
          .eq('id', id)
          .in('status', ['paid', 'preparing'])
          .select('id'),
      )
      if (!changed.length) return fail('그사이 주문 상태가 바뀌었습니다. 새로고침해 주세요.', 409)
      must(
        await db()
          .from('shipments')
          .insert({ order_id: id, carrier, tracking_no: trackingNo, shipped_at: now, delivered_at: tracked ? null : now }),
      )
      alimtalkShipped(id)
      message = tracked
        ? `발송 처리했습니다. 배송 중이며, 택배사에서 배달 완료되면 자동으로 배송 완료로 바뀝니다. (송장 ${trackingNo})`
        : `발송 처리했습니다. 배송 완료로 바뀌었습니다. (송장 ${trackingNo})`
      break
    }
    case 'deliver': {
      if (order.status !== 'shipping') return fail('배송 중인 주문만 배송 완료 처리할 수 있습니다.', 409)
      const done = must(await db().from('orders').update({ status: 'delivered' }).eq('id', id).eq('status', 'shipping').select('id'))
      if (!done.length) return fail('그사이 주문 상태가 바뀌었습니다. 새로고침해 주세요.', 409)
      must(await db().from('shipments').update({ delivered_at: now }).eq('order_id', id).is('delivered_at', null))
      alimtalkDelivered(id)
      message = '배송 완료 처리했습니다.'
      break
    }
    case 'cancel': {
      const reason = clean(body.reason, 200)
      if (!reason) return fail('취소 사유를 입력하세요.')
      const result = await cancelBeforeShipping(order, reason, adminId)
      if (result.error) return result
      message = result.message
      break
    }
    case 'refund': {
      const result = await refundAfterShipping(order, body, adminId)
      if (result.error) return result
      message = result.message
      break
    }
    case 'compensate': {
      // 환불 대신 적립금으로 보상하고 반품·교환 신청을 닫습니다. (신선식품 일부 상함 등)
      const points = Math.floor(Number(body.points))
      const note = clean(body.note, 300)
      if (!Number.isInteger(points) || points < 1 || points > 1_000_000) return fail('보상할 적립금을 1원 이상으로 입력하세요.')
      const group = must(await db().from('order_groups').select('buyer_id').eq('id', order.group_id).maybeSingle())
      if (!group?.buyer_id) return fail('구매자를 찾을 수 없습니다.', 409)
      const label = `적립금 ${points.toLocaleString('ko-KR')}원 보상${note ? ` · ${note}` : ''}`
      // 신청을 먼저 닫고(한 번만 성공), 닫은 경우에만 적립합니다. 버튼을 두 번 눌러도 두 번 쌓이지 않습니다.
      const closed = await closeClaim(order, label, adminId, now)
      if (closed.error) return closed
      must(await db().from('point_transactions').insert({ user_id: group.buyer_id, amount: points, reason: `보상 · ${note || '상품 문제'}`, order_id: id }))
      message = `적립금 ${points.toLocaleString('ko-KR')}원으로 보상하고 신청을 닫았습니다.`
      break
    }
    case 'exchangeDone': {
      // 교환: 새 상품을 보냈으면 환불 없이 신청을 닫습니다.
      const note = clean(body.note, 300)
      const closed = await closeClaim(order, `교환 완료${note ? ` · ${note}` : ''}`, adminId, now)
      if (closed.error) return closed
      message = '교환 완료로 신청을 닫았습니다.'
      break
    }
    case 'reject': {
      const note = clean(body.note, 500)
      if (!note) return fail('거절 사유를 입력하세요.')
      if (!['refund_requested', 'disputed'].includes(order.status)) return fail('반품·분쟁 중인 주문이 아닙니다.', 409)
      // 지금도 반품·분쟁 중일 때만 바꿉니다. 그사이 환불·취소된 주문을 '배송 완료'로 되살리지 않게.
      const changed = must(
        await db().from('orders').update({ status: 'delivered' }).eq('id', id).in('status', ['refund_requested', 'disputed']).select('id'),
      )
      if (!changed.length) return fail('그사이 주문 상태가 바뀌었습니다. 새로고침해 주세요.', 409)
      must(
        await db()
          .from('refunds')
          .update({ status: 'rejected', reject_reason: note, processed_by: adminId, processed_at: now })
          .eq('order_id', id)
          .eq('status', 'requested'),
      )
      must(
        await db()
          .from('disputes')
          .update({ status: 'resolved', resolution: `환불 거절 · ${note}`, resolved_by: adminId, resolved_at: now })
          .eq('order_id', id)
          .neq('status', 'resolved'),
      )
      message = '환불 요청을 거절했습니다.'
      break
    }
    default:
      return fail('알 수 없는 처리입니다.')
  }
  return { item: await loadAdminOrder(id), message }
}

async function cancelBeforeShipping(order, reason, adminId) {
  if (!['pending', 'paid', 'preparing'].includes(order.status)) return fail('보내기 전 주문만 취소할 수 있습니다.', 409)
  const group = await loadGroup(order.group_id)
  const payment = currentPayment(group.payments)
  if (!payment || !['ready', 'paid', 'partial_cancelled'].includes(payment.status)) return fail('취소할 결제가 없습니다.', 409)
  if (payment.method === 'vbank' && payment.status !== 'ready') {
    return fail('입금된 가상계좌는 환불 계좌가 필요합니다. 토스페이먼츠 상점관리자에서 환불한 뒤 [결제·수익 관리]에서 다시 확인하세요.', 409)
  }

  // 입금 전 가상계좌는 부분 취소가 안 되므로 묶음 전체를 취소합니다.
  const whole = payment.status === 'ready'
  const targets = whole ? group.orders.filter((o) => o.status !== 'cancelled') : group.orders.filter((o) => o.id === order.id)
  const amount = whole ? null : orderTotal(order)
  try {
    await cancelTossPayment(group, payment, { reason, amount, key: `admin-cancel-${order.id}` })
  } catch (err) {
    if (err instanceof TossError) return fail(`토스 취소 실패: ${err.message}`, 400)
    throw err
  }
  // 이번에 실제로 취소된 주문에만 환불 기록을 남깁니다. (두 번 눌렀거나 웹훅이 먼저 반영했으면 건너뜀)
  const released = await releaseOrders(group, targets.map((o) => o.id))
  if (!whole && released.includes(order.id)) {
    must(
      await db().from('refunds').insert({
        order_id: order.id,
        payment_id: payment.id,
        amount: orderTotal(order),
        reason,
        kind: 'cancel',
        status: 'done',
        requested_by: adminId,
        processed_by: adminId,
        processed_at: new Date().toISOString(),
      }),
    )
  }
  return {
    message: whole
      ? `입금 전 가상계좌라 같은 결제의 주문 ${targets.length}건을 모두 취소했습니다.`
      : `주문을 취소하고 ${orderTotal(order).toLocaleString('ko-KR')}원을 환불했습니다.`,
  }
}

async function refundAfterShipping(order, body, adminId) {
  if (!['refund_requested', 'disputed'].includes(order.status)) return fail('반품·분쟁 중인 주문만 환불할 수 있습니다.', 409)
  const remaining = orderTotal(order) - doneRefunds(order)
  const amount = Number(body.amount)
  if (!Number.isInteger(amount) || amount < 1 || amount > remaining) {
    return fail(`환불 금액은 1원 이상 ${remaining.toLocaleString('ko-KR')}원 이하로 입력하세요.`)
  }
  const group = await loadGroup(order.group_id)
  const payment = currentPayment(group.payments)
  if (!payment || !['paid', 'partial_cancelled'].includes(payment.status)) return fail('환불할 결제가 없습니다.', 409)
  if (payment.method === 'vbank') {
    return fail('가상계좌 결제는 환불 계좌가 필요합니다. 토스페이먼츠 상점관리자에서 환불한 뒤 [결제·수익 관리]에서 다시 확인하세요.', 409)
  }
  if (payment.balance_amount != null && amount > payment.balance_amount) return fail('남은 결제 금액보다 많이 환불할 수 없습니다.')

  const note = clean(body.note, 500)
  const requested = (order.refunds ?? []).filter((r) => r.status === 'requested')
  const reason = note || requested[0]?.reason || '반품 환불'
  const done = doneRefunds(order)
  try {
    await cancelTossPayment(group, payment, { reason, amount, key: `admin-refund-${order.id}-${done}-${amount}` })
  } catch (err) {
    if (err instanceof TossError) return fail(`토스 환불 실패: ${err.message}`, 400)
    throw err
  }

  const now = new Date().toISOString()
  const full = amount === remaining
  // 조건부로 바꿉니다. 그사이 토스 상태 반영(웹훅)이 이 주문을 먼저 닫았으면 환불 기록을 또 남기지 않습니다.
  const changed = must(
    await db()
      .from('orders')
      .update({ status: full ? 'cancelled' : 'delivered' })
      .eq('id', order.id)
      .in('status', ['refund_requested', 'disputed'])
      .select('id'),
  )
  if (!changed.length) return { message: `${amount.toLocaleString('ko-KR')}원 환불했습니다. (토스 결제 상태가 먼저 반영돼 있었습니다)` }
  const processed = { status: 'done', amount, processed_by: adminId, processed_at: now }
  if (requested.length) {
    // 가장 최근 신청을 처리한 것으로 남기고, 나머지 신청은 함께 닫습니다.
    const [latest, ...rest] = [...requested].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    must(await db().from('refunds').update({ ...processed, ...(note && { reason: `${latest.reason ?? ''} · ${note}` }) }).eq('id', latest.id))
    if (rest.length) {
      must(
        await db()
          .from('refunds')
          .update({ status: 'rejected', reject_reason: '같은 주문의 다른 신청으로 처리됨', processed_by: adminId, processed_at: now })
          .in('id', rest.map((r) => r.id)),
      )
    }
  } else {
    must(
      await db()
        .from('refunds')
        .insert({ order_id: order.id, payment_id: payment.id, reason, kind: 'refund', requested_by: adminId, ...processed }),
    )
  }
  must(
    await db()
      .from('disputes')
      .update({
        status: 'resolved',
        resolution: `${full ? '전액' : '부분'} 환불 ${amount.toLocaleString('ko-KR')}원${note ? ` · ${note}` : ''}`,
        resolved_by: adminId,
        resolved_at: now,
      })
      .eq('order_id', order.id)
      .neq('status', 'resolved'),
  )
  // 이미 정산에 들어간 주문이면 아직 지급 전인 정산을 보류합니다. (환불한 돈까지 판매자에게 나가지 않게)
  await holdSettlementsForOrders([order.id], `${full ? '전액' : '부분'} 환불 ${amount.toLocaleString('ko-KR')}원`)
  return { message: `${amount.toLocaleString('ko-KR')}원 ${full ? '전액' : '부분'} 환불했습니다.` }
}

// ---------------------------------------------------------------------------
// 결제·수익 관리
// ---------------------------------------------------------------------------

export async function listAdminPayments() {
  const rows = must(
    await db()
      .from('payments')
      .select('*, order_groups(id, buyer_id, total_amount, ordered_at)')
      .order('created_at', { ascending: false })
      .limit(500),
  )
  const buyers = await nameMap('profiles', 'id', 'name', rows.map((p) => p.order_groups?.buyer_id))
  return rows.map((p) => {
    const raw = p.raw ?? {}
    const balance = p.balance_amount ?? (p.status === 'paid' ? p.amount : 0)
    return {
      id: p.id,
      groupId: p.group_id,
      buyerName: buyers[p.order_groups?.buyer_id] ?? '-',
      method: raw.easyPay?.provider ? `간편결제 · ${raw.easyPay.provider}` : (METHOD_LABEL[p.method] ?? raw.method ?? '-'),
      amount: p.amount,
      balance: ['paid', 'partial_cancelled'].includes(p.status) ? balance : 0,
      refunded: ['paid', 'partial_cancelled', 'cancelled'].includes(p.status) && p.paid_at ? p.amount - balance : 0,
      status: p.status,
      createdAt: kst(p.created_at),
      paidAt: kst(p.paid_at),
      cancelledAt: kst(p.cancelled_at),
      receiptUrl: p.receipt_url,
      paymentKey: p.provider_tx_id,
      failReason: p.status === 'failed' ? (raw.message ?? raw.failure?.message ?? null) : null,
      vbank: raw.virtualAccount
        ? { account: raw.virtualAccount.accountNumber, dueDate: kst(raw.virtualAccount.dueDate) }
        : null,
    }
  })
}

// ---------------------------------------------------------------------------
// 매출·수익 통계 (대시보드 + 결제·수익 관리)
// ---------------------------------------------------------------------------

/**
 * 매출 = 결제된 판매자 주문 금액(상품+배송비), 환불 = 처리 완료된 환불·취소 금액.
 * 수수료 수익 = (매출 - 환불) × 판매자 수수료율. 정산 금액과 같은 계산입니다.
 * 결제 전 주문, 입금 전에 취소된 가상계좌 주문은 빠집니다.
 */
async function salesRows(since) {
  const rows = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, seller_id, amount, shipping_fee, status, created_at, refunds(amount, status), order_items(product_id, product_name, qty)')
      .gte('created_at', since.toISOString())
      .neq('status', 'pending')
      .order('id'),
  )
  return rows
    .map((o) => ({ ...o, gross: orderTotal(o), refunded: Math.min(orderTotal(o), doneRefunds(o)) }))
    .filter((o) => o.status !== 'cancelled' || o.refunded > 0)
}

const monthKey = (iso) => kstDay(iso).slice(0, 7)

export async function getRevenueStats() {
  const now = new Date()
  const thisMonth = kstDay(now).slice(0, 7)
  const [y, m] = thisMonth.split('-').map(Number)
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (5 - i), 1))
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  })
  const since = new Date(`${months[0]}-01T00:00:00+09:00`)
  // 주간 통계용 8주 전부터와 비교해 더 이른 쪽부터 읽습니다.
  const weekStart = startOfWeekKst(now)
  const eightWeeks = new Date(weekStart.getTime() - 7 * 7 * DAY)
  const from = eightWeeks < since ? eightWeeks : since

  const [rows, rates, paidOut] = await Promise.all([
    salesRows(from),
    db()
      .from('seller_profiles')
      .select('user_id, shop_name, commission_rate')
      .then((r) => must(r)),
    db()
      .from('settlements')
      .select('payout_amount, paid_at')
      .eq('status', 'paid')
      .gte('paid_at', since.toISOString())
      .then((r) => must(r)),
  ])
  const rate = Object.fromEntries(rates.map((s) => [s.user_id, Number(s.commission_rate ?? 10)]))
  const shop = Object.fromEntries(rates.map((s) => [s.user_id, s.shop_name]))
  const commissionOf = (o) => Math.round(((o.gross - o.refunded) * (rate[o.seller_id] ?? 10)) / 100)

  const monthly = months.map((month) => {
    const list = rows.filter((o) => monthKey(o.created_at) === month)
    const gross = list.reduce((s, o) => s + o.gross, 0)
    const refunds = list.reduce((s, o) => s + o.refunded, 0)
    return {
      month,
      orders: list.length,
      gross,
      refunds,
      net: gross - refunds,
      commission: list.reduce((s, o) => s + commissionOf(o), 0),
      paidOut: paidOut.filter((p) => monthKey(p.paid_at) === month).reduce((s, p) => s + p.payout_amount, 0),
    }
  })

  const weekly = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(weekStart.getTime() - (7 - i) * 7 * DAY)
    const end = new Date(start.getTime() + 7 * DAY)
    const amount = rows
      .filter((o) => new Date(o.created_at) >= start && new Date(o.created_at) < end)
      .reduce((s, o) => s + o.gross - o.refunded, 0)
    return { label: `${kstDay(start).slice(5).replace('-', '/')}~`, amount }
  })

  const monthRows = rows.filter((o) => monthKey(o.created_at) === thisMonth)
  const bySellerMap = {}
  for (const o of monthRows) bySellerMap[o.seller_id] = (bySellerMap[o.seller_id] ?? 0) + o.gross - o.refunded
  const bySeller = Object.entries(bySellerMap)
    .map(([id, amount]) => ({ name: shop[id] ?? '-', amount }))
    .sort((a, b) => b.amount - a.amount)

  const d30 = now.getTime() - 30 * DAY
  const sold = {}
  for (const o of rows) {
    if (!isSold(o.status) || new Date(o.created_at).getTime() < d30) continue
    for (const it of o.order_items ?? []) {
      const key = it.product_id ?? it.product_name
      sold[key] ??= { id: key, name: it.product_name, sellerName: shop[o.seller_id] ?? '-', sold30d: 0 }
      sold[key].sold30d += it.qty
    }
  }
  const topProducts = Object.values(sold)
    .sort((a, b) => b.sold30d - a.sold30d)
    .slice(0, 5)

  return { monthly, weekly, bySeller, topProducts, thisMonth: monthly[monthly.length - 1] }
}

/**
 * 매출 분석(대시보드 그래프·상품 랭킹). 최근 12개월 주문을 날짜·상점·상품 단위로 가볍게 내려 주고,
 * 기간·상점별 묶기는 화면(SalesAnalytics)에서 합니다.
 * - 상점 매출 = 주문 금액(상품+배송비) - 환불. 위 통계와 같은 기준입니다.
 * - 상품 매출 = 상품 금액(배송비 제외)에서 그 주문의 환불 비율만큼 뺀 값.
 * - 환불·취소된 주문의 수량은 판매량에 넣지 않습니다.
 * - 평균 별점은 기간과 상관없이 공개된 구매 후기 전체로 냅니다.
 */
export async function getSalesAnalytics() {
  const now = new Date()
  const [y, m] = kstDay(now).slice(0, 7).split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 12, 1))
  const since = new Date(`${first.toISOString().slice(0, 7)}-01T00:00:00+09:00`)

  const [rows, shops, reviews] = await Promise.all([
    fetchAll(() =>
      db()
        .from('orders')
        .select('id, seller_id, amount, shipping_fee, status, created_at, order_groups(buyer_id), refunds(amount, status), order_items(product_id, product_name, unit_price, qty)')
        .gte('created_at', since.toISOString())
        .neq('status', 'pending')
        .order('id'),
    ),
    db()
      .from('seller_profiles')
      .select('user_id, shop_name, created_at')
      .order('created_at')
      .then((r) => must(r)),
    fetchAll(() => db().from('reviews').select('product_id, rating, products(name, seller_id)').eq('status', 'visible').order('id')),
  ])

  const orders = []
  const items = []
  const products = {}
  for (const o of rows) {
    const gross = orderTotal(o)
    const refunded = Math.min(gross, doneRefunds(o))
    if (o.status === 'cancelled' && refunded === 0) continue // 입금 전에 취소된 주문
    const keep = gross ? (gross - refunded) / gross : 0
    // 판매량은 손님 화면 판매 순과 같은 기준 (soldStatus.js)
    const counted = isSold(o.status)
    const d = kstDay(o.created_at)
    orders.push({ d, s: o.seller_id, net: gross - refunded })
    for (const it of o.order_items ?? []) {
      const p = it.product_id ?? `name:${it.product_name}`
      products[p] ??= { name: it.product_name, s: o.seller_id, rating: null, reviews: 0 }
      items.push({ d, s: o.seller_id, p, o: o.id, b: o.order_groups?.buyer_id ?? null, q: counted ? it.qty : 0, a: Math.round(it.unit_price * it.qty * keep) })
    }
  }

  const stars = {}
  for (const r of reviews) {
    stars[r.product_id] ??= { sum: 0, n: 0, name: r.products?.name, s: r.products?.seller_id }
    stars[r.product_id].sum += r.rating
    stars[r.product_id].n += 1
  }
  for (const [id, v] of Object.entries(stars)) {
    products[id] ??= { name: v.name ?? '-', s: v.s ?? null }
    products[id].rating = averageRating(v.sum, v.n)
    products[id].reviews = v.n
  }

  return {
    since: kstDay(since),
    today: kstDay(now),
    shops: shops.map((s) => ({ id: s.user_id, name: s.shop_name ?? '-' })),
    orders,
    items,
    products,
  }
}

/** 이번 주 월요일 0시(KST) */
function startOfWeekKst(now) {
  const today = new Date(`${kstDay(now)}T00:00:00+09:00`)
  const dow = new Date(today.getTime() + 9 * 3600_000).getUTCDay() // 0=일
  return new Date(today.getTime() - ((dow + 6) % 7) * DAY)
}

// ---------------------------------------------------------------------------
// 정산 관리
// ---------------------------------------------------------------------------

const maskAccount = (v) => (v ? `${'*'.repeat(Math.max(0, String(v).length - 4))}${String(v).slice(-4)}` : '')

function toSettlement(s) {
  const p = s.seller_profiles ?? {}
  const net = s.sales - s.refunds
  return {
    id: s.id,
    sellerId: s.seller_id,
    sellerName: p.shop_name ?? '-',
    period: `${s.period_start} ~ ${s.period_end}`,
    periodEnd: s.period_end,
    sales: s.sales,
    refunds: s.refunds,
    net,
    commissionRate: Number(s.commission_rate),
    commission: s.commission,
    payout: s.payout_amount,
    payoutDate: s.payout_date,
    paidAt: s.paid_at ? kst(s.paid_at) : null,
    status: s.status,
    holdReason: s.hold_reason,
    bank: p.settlement_bank ? `${p.settlement_bank} ${maskAccount(p.settlement_account)} (${p.settlement_holder ?? '-'})` : '등록 안 됨',
    itemCount: s.settlement_items?.[0]?.count ?? 0,
    // 토스 지급대행 (src/lib/admin/payouts.js). 마이그레이션 0033 전에는 모두 null
    payoutId: s.payout_id ?? null,
    payoutStatus: s.payout_status ?? null,
    payoutRequestedAt: s.payout_requested_at ? kst(s.payout_requested_at) : null,
    payoutError: s.payout_error ?? null,
  }
}

const SETTLEMENT_SELECT =
  '*, seller_profiles(shop_name, settlement_bank, settlement_account, settlement_holder), settlement_items(count)'

export async function listSettlements() {
  const rows = must(await db().from('settlements').select(SETTLEMENT_SELECT).order('period_end', { ascending: false }).limit(500))
  return rows.map(toSettlement)
}

/**
 * 정산에 넣는 주문 상태. 배송 완료(delivered)는 아직 반품 신청·환불이 될 수 있어서 넣지 않고,
 * 구매 확정(손님이 누르거나, 배송 완료 뒤 '자동 구매확정' 일수가 지나 예약 작업이 확정)된 주문만 넣습니다.
 */
const SETTLE_STATUSES = ['confirmed']

/**
 * 판매자별 정산 예정 금액. 아직 정산에 안 들어간 주문을 판매자별로 모아 미리 계산합니다. (DB에 쓰지 않음)
 *   ready   = 구매 확정 → 다음 정산을 만들면 바로 들어갈 주문
 *   coming  = 결제 완료·준비 중·배송 중·배송 완료 → 구매 확정되면 정산 대상이 될 주문
 * 지급 예정액 = 판매 금액(상품+배송비) − 환불 − 수수료(판매자별 수수료율). 정산 만들기와 같은 계산입니다.
 * @returns {Promise<{ sellerId: string, sellerName: string, commissionRate: number,
 *   ready: { orders: number, sales: number, refunds: number, commission: number, payout: number },
 *   coming: { orders: number, sales: number } }[]>}
 */
/** 어제 날짜까지로 정산을 만들면 받는 지급 예정일 (= 어제 + 7일 = 오늘 + 6일, 한국 날짜) */
export const nextPayoutDay = (now = new Date()) => kstDay(new Date(now.getTime() + 6 * DAY))

export async function listUpcomingBySeller() {
  const orders = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, seller_id, status, amount, shipping_fee, refunds(amount, status), settlement_items(id)')
      .in('status', ['paid', 'preparing', 'shipping', 'delivered', 'confirmed'])
      .order('id'),
  )
  const open = orders.filter((o) => !(o.settlement_items ?? []).length)
  if (!open.length) return []
  const sellerIds = [...new Set(open.map((o) => o.seller_id))]
  const profiles = must(await db().from('seller_profiles').select('user_id, shop_name, commission_rate').in('user_id', sellerIds))
  const byId = Object.fromEntries(profiles.map((p) => [p.user_id, p]))

  return sellerIds
    .map((sellerId) => {
      const list = open.filter((o) => o.seller_id === sellerId)
      const rate = Number(byId[sellerId]?.commission_rate ?? 10)
      const ready = list.filter((o) => SETTLE_STATUSES.includes(o.status))
      const coming = list.filter((o) => !ready.includes(o))
      const net = (o) => orderTotal(o) - Math.min(orderTotal(o), doneRefunds(o))
      const sales = ready.reduce((sum, o) => sum + orderTotal(o), 0)
      const refunds = ready.reduce((sum, o) => sum + Math.min(orderTotal(o), doneRefunds(o)), 0)
      const commission = ready.reduce((sum, o) => sum + Math.round((net(o) * rate) / 100), 0)
      return {
        sellerId,
        sellerName: byId[sellerId]?.shop_name ?? '-',
        commissionRate: rate,
        ready: { orders: ready.length, sales, refunds, commission, payout: sales - refunds - commission },
        coming: { orders: coming.length, sales: coming.reduce((sum, o) => sum + orderTotal(o), 0) },
      }
    })
    .sort((a, b) => b.ready.payout - a.ready.payout || b.coming.sales - a.coming.sales)
}

/**
 * 정산 만들기: periodEnd(KST 날짜)까지 주문된 것 가운데 구매 확정된 주문(SETTLE_STATUSES) 중 아직 정산에 안 들어간 것을
 * 판매자별로 묶어 '지급 예정' 정산을 만듭니다. 지급 예정일 = 기간 끝 + 7일.
 * @returns {Promise<{ created: number, skipped: number, items: object[] } | { error: string, status: number }>}
 */
export async function generateSettlements(periodEnd) {
  if (typeof periodEnd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd) || Number.isNaN(Date.parse(periodEnd))) {
    return fail('정산 기간 끝 날짜를 확인하세요.')
  }
  if (periodEnd >= kstDay(new Date())) return fail('정산 기간은 어제까지만 정할 수 있습니다.')

  const orders = await fetchAll(() =>
    db()
      .from('orders')
      .select('id, seller_id, amount, shipping_fee, created_at, refunds(amount, status)')
      .in('status', SETTLE_STATUSES)
      .lt('created_at', kstDayEnd(periodEnd).toISOString())
      .order('id'),
  )
  if (!orders.length) return { created: 0, items: [] }

  const settled = new Set()
  for (let i = 0; i < orders.length; i += 200) {
    const ids = orders.slice(i, i + 200).map((o) => o.id)
    for (const r of must(await db().from('settlement_items').select('order_id').in('order_id', ids))) settled.add(r.order_id)
  }
  const pending = orders.filter((o) => !settled.has(o.id))
  if (!pending.length) return { created: 0, items: [] }

  const sellerIds = [...new Set(pending.map((o) => o.seller_id))]
  const profiles = must(await db().from('seller_profiles').select('user_id, commission_rate').in('user_id', sellerIds))
  const rate = Object.fromEntries(profiles.map((p) => [p.user_id, Number(p.commission_rate ?? 10)]))
  const payoutDate = kstDay(new Date(new Date(`${periodEnd}T00:00:00+09:00`).getTime() + 7 * DAY))

  const createdIds = []
  let skipped = 0
  for (const sellerId of sellerIds) {
    const list = pending.filter((o) => o.seller_id === sellerId)
    const r = rate[sellerId] ?? 10
    const lines = list.map((o) => {
      const amount = orderTotal(o) - Math.min(orderTotal(o), doneRefunds(o))
      return { order: o, amount, commission: Math.round((amount * r) / 100) }
    })
    const sales = list.reduce((s, o) => s + orderTotal(o), 0)
    const refunds = list.reduce((s, o) => s + Math.min(orderTotal(o), doneRefunds(o)), 0)
    const commission = lines.reduce((s, l) => s + l.commission, 0)
    const settlement = must(
      await db()
        .from('settlements')
        .insert({
          seller_id: sellerId,
          period_start: list.map((o) => kstDay(o.created_at)).sort()[0],
          period_end: periodEnd,
          sales,
          refunds,
          commission_rate: r,
          commission,
          pg_fee: 0,
          payout_amount: sales - refunds - commission,
          status: 'scheduled',
          payout_date: payoutDate,
        })
        .select('id')
        .single(),
    )
    const { error } = await db()
      .from('settlement_items')
      .insert(lines.map((l) => ({ settlement_id: settlement.id, order_id: l.order.id, amount: l.amount, commission: l.commission, pg_fee: 0 })))
    // 23505: 다른 요청이 같은 주문을 먼저 정산함 (settlement_items.order_id unique, 마이그레이션 0028)
    if (error && error.code !== '23505') {
      await db().from('settlements').delete().eq('id', settlement.id)
      throw new Error(`Supabase: ${error.message}`)
    }
    // 동시에 정산을 만들면 같은 주문이 두 정산에 들어갈 수 있습니다. 넣은 뒤 다시 보고, 겹치면 이번 것을 지웁니다.
    // (둘 다 지워질 수는 있어도 두 번 정산되지는 않습니다. 다시 만들면 남은 주문만 들어갑니다.)
    const overlap =
      !error &&
      must(
        await db()
          .from('settlement_items')
          .select('id')
          .in('order_id', list.map((o) => o.id))
          .neq('settlement_id', settlement.id)
          .limit(1),
      ).length > 0
    if (error || overlap) {
      await db().from('settlements').delete().eq('id', settlement.id)
      skipped += 1
      continue
    }
    createdIds.push(settlement.id)
  }
  const rows = createdIds.length ? must(await db().from('settlements').select(SETTLEMENT_SELECT).in('id', createdIds)) : []
  return { created: createdIds.length, skipped, items: rows.map(toSettlement) }
}

/**
 * 정산 상태 바꾸기
 *   hold { reason }  지급 예정 → 보류
 *   release          보류 → 지급 예정
 *   pay              지급 예정 → 지급 완료 (판매자 계좌로 직접 송금한 뒤)
 */
export async function settlementAction(ids, action, reason) {
  const list = (Array.isArray(ids) ? ids : [ids]).filter((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200)
  if (!list.length) return fail('정산을 선택하세요.')
  const plans = {
    hold: { from: 'scheduled', patch: { status: 'held', hold_reason: clean(reason, 300) } },
    release: { from: 'held', patch: { status: 'scheduled', hold_reason: null } },
    pay: { from: 'scheduled', patch: { status: 'paid', paid_at: new Date().toISOString() } },
  }
  const plan = plans[action]
  if (!plan) return fail('알 수 없는 처리입니다.')
  if (action === 'hold' && !plan.patch.hold_reason) return fail('보류 사유를 입력하세요.')

  // 토스 송금이 진행 중(요청됨·송금 중)인 정산은 직접 지급 완료·보류하지 않습니다. 두 번 지급되거나 상태가 엇갈립니다.
  // (토스 송금이 끝나면 웹훅이 'pay'를 부르는데, 그때는 COMPLETED라 여기 걸리지 않습니다)
  if (action !== 'release') {
    const current = must(await db().from('settlements').select('*, seller_profiles(shop_name)').in('id', list))
    const busy = current.filter((s) => PAYOUT_ACTIVE.includes(s.payout_status))
    if (busy.length) {
      const names = busy.map((s) => `${s.seller_profiles?.shop_name ?? '판매자'}(${PAYOUT_STATUS[s.payout_status][0]})`).join(', ')
      return fail(`토스 송금이 진행 중인 정산은 직접 처리할 수 없습니다: ${names}. 송금이 끝나거나 취소된 뒤 다시 하세요.`, 409)
    }
  }

  const changed = must(
    await db().from('settlements').update(plan.patch).in('id', list).eq('status', plan.from).select('id'),
  ).map((r) => r.id)
  if (!changed.length) return fail('이미 처리된 정산입니다. 새로고침해 주세요.', 409)
  const rows = must(await db().from('settlements').select(SETTLEMENT_SELECT).in('id', changed))
  return { items: rows.map(toSettlement) }
}

// ---------------------------------------------------------------------------
// 대시보드 '처리할 일' 건수
// ---------------------------------------------------------------------------

export async function countRefundDisputes() {
  const { count, error } = await db()
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ['refund_requested', 'disputed'])
  if (error) throw new Error(`Supabase: ${error.message}`)
  return count ?? 0
}

export async function countUnshipped(days) {
  const { count, error } = await db()
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ['paid', 'preparing'])
    .lt('created_at', new Date(Date.now() - days * DAY).toISOString())
  if (error) throw new Error(`Supabase: ${error.message}`)
  return count ?? 0
}
