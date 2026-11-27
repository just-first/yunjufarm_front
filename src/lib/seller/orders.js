import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { adminOrderAction } from '@/lib/admin/orders.js'
import { currentPayment, METHOD_LABEL } from '@/lib/shop/orderView.js'
import { getShippingDefaults } from '@/lib/settings/site.js'
import { dayLabel, shipLate } from '@/lib/seller/shipDeadline.js'
import { isMissingColumn, MIGRATION_NEEDED } from '@/lib/db/missingColumn.js'
import { fetchAll } from '@/lib/db/fetchAll.js'

// 판매자 센터: 주문 확인(발송·송장) · 정산 내역. 본인(seller_id = 로그인한 판매자) 것만 읽고 씁니다.
// 취소·발송 처리는 관리자 처리(src/lib/admin/orders.js)를 그대로 써서 토스 취소·재고 복구가 똑같이 됩니다.
// 반품·분쟁 환불은 관리자만 합니다. 전체 설명: docs/toss-payment.md

const fail = (error, status = 400) => ({ error, status })
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const isUuid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
/** KST 'YYYY-MM-DD HH:mm' */
const kst = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : null)
const doneRefunds = (o) => (o.refunds ?? []).filter((r) => r.status === 'done').reduce((s, r) => s + r.amount, 0)

// 판매자에게 보이는 주문 상태 (결제 전 pending은 아예 보이지 않습니다)
export const SELLER_STATUS = {
  paid: '결제 완료',
  preparing: '상품 준비 중',
  shipping: '배송 중',
  delivered: '배송 완료',
  confirmed: '구매 확정',
  refund_requested: '반품 신청',
  disputed: '분쟁 중',
  cancelled: '취소',
}
// 받는 분 연락처·주소는 보내야 하는 동안만 보여 줍니다.
const SHOW_ADDRESS = ['paid', 'preparing', 'shipping', 'refund_requested', 'disputed']

const ORDER_SELECT =
  '*, order_items(id, product_name, option_label, qty, unit_price), shipments(*), refunds(*), ' +
  'order_groups!inner(id, ordered_at, address_snapshot, payments(*))'

function toSellerOrder(o) {
  const payment = currentPayment(o.order_groups.payments)
  const shipment = [...(o.shipments ?? [])].sort((a, b) => ((a.shipped_at ?? '') < (b.shipped_at ?? '') ? 1 : -1))[0]
  const addr = o.order_groups.address_snapshot ?? {}
  const requested = (o.refunds ?? []).filter((r) => r.status === 'requested').sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]
  const lastDone = (o.refunds ?? []).filter((r) => r.status === 'done').sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]
  const showAddress = SHOW_ADDRESS.includes(o.status)
  return {
    id: o.id,
    groupId: o.group_id,
    orderedAt: kst(o.order_groups.ordered_at),
    paidAt: kst(payment?.paid_at),
    status: o.status,
    statusLabel: SELLER_STATUS[o.status] ?? o.status,
    items: (o.order_items ?? []).map((i) => ({ id: i.id, name: i.product_name, option: i.option_label, qty: i.qty, price: i.unit_price })),
    amount: o.amount,
    shippingFee: o.shipping_fee,
    total: o.amount + o.shipping_fee,
    refunded: doneRefunds(o),
    isVbank: payment?.method === 'vbank',
    method: payment ? (payment.raw?.easyPay?.provider ?? METHOD_LABEL[payment.method] ?? '-') : '-',
    receiver: {
      name: addr.recipient ?? '',
      phone: showAddress ? (addr.phone ?? '') : '',
      address: showAddress ? [addr.postcode && `(${addr.postcode})`, addr.address1, addr.address2].filter(Boolean).join(' ') : '',
      memo: showAddress ? (addr.memo ?? '') : '',
    },
    shipment: shipment
      ? { carrier: shipment.carrier, trackingNo: shipment.tracking_no, shippedAt: kst(shipment.shipped_at), deliveredAt: kst(shipment.delivered_at) }
      : null,
    claim: requested
      ? {
          id: requested.id,
          kind: requested.kind === 'exchange' ? '교환' : '반품',
          reason: requested.reason ?? '반품 신청',
          at: kst(requested.created_at),
          images: requested.images ?? [],
          decision: requested.seller_decision ?? null,
          note: requested.seller_note ?? '',
          returnCarrier: requested.return_carrier ?? '',
          returnTrackingNo: requested.return_tracking_no ?? '',
        }
      : null,
    closeNote: lastDone ? `${lastDone.kind === 'cancel' ? '취소' : '환불'} ${lastDone.amount.toLocaleString('ko-KR')}원 · ${lastDone.reason ?? ''}` : null,
  }
}

/** 주문 목록에 다 싣는 최근 주문 수. 처리할 주문(OPEN_STATUSES)은 이보다 오래돼도 모두 싣습니다. */
export const SELLER_ORDERS_RECENT = 300
const OPEN_STATUSES = ['paid', 'preparing', 'shipping', 'refund_requested', 'disputed']

export async function listSellerOrders(sellerId) {
  // 최근 300건 + 아직 처리할 주문 전부(오래돼서 300건 밖으로 밀려도 보내기·환불을 놓치지 않게)
  const [recent, open] = await Promise.all([
    db()
      .from('orders')
      .select(ORDER_SELECT)
      .eq('seller_id', sellerId)
      .neq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(SELLER_ORDERS_RECENT)
      .then(must),
    fetchAll(() =>
      db()
        .from('orders')
        .select(ORDER_SELECT)
        .eq('seller_id', sellerId)
        .in('status', OPEN_STATUSES)
        .order('created_at', { ascending: false })
        .order('id'),
    ),
  ])
  const byId = new Map([...recent, ...open].map((o) => [o.id, o]))
  const rows = [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const rules = await shipRulesOf(sellerId).catch(() => null)
  return rows.map((o) => withShipBy(toSellerOrder(o), o, rules))
}

/** 이 판매자의 발송 규칙 (판매자가 정하지 않은 칸은 사이트 기본값) */
async function shipRulesOf(sellerId) {
  const [profile, defaults] = await Promise.all([
    db().from('seller_profiles').select('ship_weekdays, ship_cutoff_hour').eq('user_id', sellerId).maybeSingle().then(must),
    getShippingDefaults(),
  ])
  return {
    shipWeekdays: profile?.ship_weekdays?.length ? profile.ship_weekdays : defaults.shipWeekdays,
    cutoffHour: profile?.ship_cutoff_hour ?? defaults.cutoffHour,
  }
}

/** 보낼 주문에 발송 기한(shipBy)·지난 날수(lateDays)를 붙입니다. 화면 위 '기한 지남' 경고에 씁니다. */
function withShipBy(item, row, rules) {
  if (!rules || !['paid', 'preparing'].includes(row.status)) return item
  const payment = currentPayment(row.order_groups.payments)
  const { shipBy, lateDays } = shipLate(payment?.paid_at ?? row.created_at, rules)
  return { ...item, shipBy: dayLabel(shipBy), lateDays }
}

/** 보낼 주문(결제 완료·상품 준비 중) 전부. 오래된 주문부터. (발송 엑셀 내려받기용, src/lib/seller/orderExcel.js) */
export async function listSellerOrdersToShip(sellerId) {
  const rows = await fetchAll(() =>
    db()
      .from('orders')
      .select(ORDER_SELECT)
      .eq('seller_id', sellerId)
      .in('status', ['paid', 'preparing'])
      .order('created_at', { ascending: true })
      .order('id'),
  )
  return rows.map(toSellerOrder)
}

async function loadSellerOrder(sellerId, id) {
  const row = must(await db().from('orders').select(ORDER_SELECT).eq('id', id).eq('seller_id', sellerId).maybeSingle())
  return row ? toSellerOrder(row) : null
}

/**
 * 판매자 주문 처리
 *   prepare                       결제 완료 → 상품 준비 중 (주문 확인)
 *   ship     { carrier, trackingNo }   결제 완료·상품 준비 중 → 송장 등록 + 배송 중(택배 조회 키 있음) 또는 배송 완료
 *   tracking { carrier, trackingNo }   보낸 주문(배송 중·배송 완료)의 송장 고치기
 *   cancel   { reason }           보내기 전 판매 취소 (품절 등). 이 판매자 몫만 토스 부분 취소 + 재고 복구
 *   claim    { decision: 'agree'|'reject', note }  손님 반품·교환 신청에 대한 판매자 의견 (환불·거절은 관리자가 확정)
 *   returnTracking { carrier, trackingNo }         반품 회수 송장 입력
 * @returns {Promise<{ item: object, message: string } | { error: string, status: number }>}
 */
export async function sellerOrderAction(sellerId, id, body) {
  if (!isUuid(id)) return fail('주문을 찾을 수 없어요.', 404)
  const order = must(await db().from('orders').select('id, status, seller_id').eq('id', id).maybeSingle())
  if (!order || order.seller_id !== sellerId) return fail('주문을 찾을 수 없어요.', 404)

  let message
  switch (body?.action) {
    case 'prepare': {
      if (order.status !== 'paid') return fail('결제 완료 상태의 주문만 상품 준비 중으로 바꿀 수 있어요.', 409)
      must(await db().from('orders').update({ status: 'preparing' }).eq('id', id).eq('status', 'paid'))
      message = '주문을 확인했어요. 상품 준비 중으로 바꿨어요.'
      break
    }
    case 'ship': {
      const result = await adminOrderAction(id, { action: 'ship', carrier: body.carrier, trackingNo: body.trackingNo }, sellerId)
      if (result.error) return result
      message = result.message.replaceAll('했습니다.', '했어요.').replace('바뀝니다.', '바뀌어요.')
      break
    }
    case 'tracking': {
      const trackingNo = clean(body.trackingNo, 50)
      const carrier = clean(body.carrier, 30) || null
      if (!trackingNo) return fail('송장번호를 입력해 주세요.')
      if (!['shipping', 'delivered'].includes(order.status)) return fail('보낸 주문만 송장을 고칠 수 있어요.', 409)
      const ships = must(await db().from('shipments').select('id, shipped_at').eq('order_id', id))
      const latest = ships.sort((a, b) => ((a.shipped_at ?? '') < (b.shipped_at ?? '') ? 1 : -1))[0]
      if (latest) must(await db().from('shipments').update({ carrier, tracking_no: trackingNo }).eq('id', latest.id))
      else must(await db().from('shipments').insert({ order_id: id, carrier, tracking_no: trackingNo, shipped_at: new Date().toISOString() }))
      message = `송장을 ${trackingNo}(으)로 고쳤어요.`
      break
    }
    case 'claim': {
      const decision = body.decision === 'agree' || body.decision === 'reject' ? body.decision : null
      const note = clean(body.note, 300)
      if (!decision) return fail('동의 또는 거절을 골라 주세요.')
      if (decision === 'reject' && !note) return fail('거절하는 까닭을 적어 주세요.')
      if (!['refund_requested', 'disputed'].includes(order.status)) return fail('반품·교환 신청 중인 주문이 아니에요.', 409)
      const { error } = await db()
        .from('refunds')
        .update({ seller_decision: decision, seller_note: note || null, seller_decided_at: new Date().toISOString() })
        .eq('order_id', id)
        .eq('status', 'requested')
      if (isMissingColumn(error)) return fail(MIGRATION_NEEDED, 503)
      must({ error })
      message = decision === 'agree' ? '동의했어요. 관리자가 환불을 마무리해요.' : '거절 의견을 남겼어요. 관리자가 확인해요.'
      break
    }
    case 'returnTracking': {
      const trackingNo = clean(body.trackingNo, 50)
      const carrier = clean(body.carrier, 30) || null
      if (!trackingNo) return fail('회수 송장번호를 입력해 주세요.')
      if (!['refund_requested', 'disputed'].includes(order.status)) return fail('반품·교환 신청 중인 주문이 아니에요.', 409)
      const { error } = await db()
        .from('refunds')
        .update({ return_carrier: carrier, return_tracking_no: trackingNo })
        .eq('order_id', id)
        .eq('status', 'requested')
      if (isMissingColumn(error)) return fail(MIGRATION_NEEDED, 503)
      must({ error })
      message = `회수 송장 ${trackingNo}을(를) 넣었어요.`
      break
    }
    case 'cancel': {
      const reason = clean(body.reason, 200)
      if (!reason) return fail('취소 사유를 입력해 주세요.')
      if (!['paid', 'preparing'].includes(order.status)) return fail('보내기 전 주문만 취소할 수 있어요.', 409)
      const result = await adminOrderAction(id, { action: 'cancel', reason: `판매자 취소 · ${reason}` }, sellerId)
      if (result.error) {
        // 입금된 가상계좌 등 판매자가 직접 못 하는 경우
        return result.status === 409 ? fail('이 주문은 직접 취소할 수 없어요. 관리자에게 취소를 요청해 주세요.', 409) : result
      }
      message = '판매를 취소했어요. 손님 결제는 환불되고 재고는 되돌렸어요.'
      break
    }
    default:
      return fail('알 수 없는 처리예요.')
  }
  return { item: await loadSellerOrder(sellerId, id), message }
}

// ---------------------------------------------------------------------------
// 정산 내역
// ---------------------------------------------------------------------------

const maskAccount = (v) => (v ? `${'*'.repeat(Math.max(0, String(v).length - 4))}${String(v).slice(-4)}` : '')

/**
 * @returns {Promise<{ settlements: object[], upcoming: { orders: number, sales: number, refunds: number }, account: object, commissionRate: number }>}
 */
export async function getSellerSettlements(sellerId) {
  const [rows, profile, confirmed] = await Promise.all([
    db().from('settlements').select('*, settlement_items(count)').eq('seller_id', sellerId).order('period_end', { ascending: false }).limit(200),
    db().from('seller_profiles').select('commission_rate, settlement_bank, settlement_account, settlement_holder').eq('user_id', sellerId).maybeSingle(),
    // 정산은 구매 확정된 주문만 넣습니다. (배송 완료는 아직 반품될 수 있음, src/lib/admin/orders.js SETTLE_STATUSES)
    fetchAll(() =>
      db().from('orders').select('id, amount, shipping_fee, refunds(amount, status), settlement_items(id)').eq('seller_id', sellerId).eq('status', 'confirmed').order('id'),
    ),
  ])
  const p = must(profile) ?? {}
  // 구매 확정됐지만 아직 정산에 안 들어간 주문 = 다음 정산에 들어갈 주문
  const waiting = confirmed.filter((o) => !(o.settlement_items ?? []).length)
  const sales = waiting.reduce((s, o) => s + o.amount + o.shipping_fee, 0)
  const refunds = waiting.reduce((s, o) => s + doneRefunds(o), 0)

  return {
    settlements: must(rows).map((s) => ({
      id: s.id,
      period: `${s.period_start} ~ ${s.period_end}`,
      sales: s.sales,
      refunds: s.refunds,
      net: s.sales - s.refunds,
      commissionRate: Number(s.commission_rate),
      commission: s.commission,
      payout: s.payout_amount,
      payoutDate: s.payout_date,
      paidAt: kst(s.paid_at),
      status: s.status,
      holdReason: s.hold_reason,
      itemCount: s.settlement_items?.[0]?.count ?? 0,
    })),
    upcoming: { orders: waiting.length, sales, refunds },
    commissionRate: Number(p.commission_rate ?? 10),
    account: {
      bank: p.settlement_bank ?? '',
      holder: p.settlement_holder ?? '',
      masked: maskAccount(p.settlement_account),
      registered: Boolean(p.settlement_bank && p.settlement_account),
    },
  }
}

/** 정산 받을 계좌 등록·변경. 계좌번호는 숫자·하이픈만 받습니다. */
export async function updateSettlementAccount(sellerId, body) {
  const bank = clean(body?.bank, 30)
  const holder = clean(body?.holder, 30)
  const account = clean(body?.account, 40).replace(/[^0-9-]/g, '')
  if (!bank || !holder || account.replace(/-/g, '').length < 6) return fail('은행·예금주·계좌번호를 확인해 주세요.')
  must(
    await db()
      .from('seller_profiles')
      .update({ settlement_bank: bank, settlement_account: account, settlement_holder: holder })
      .eq('user_id', sellerId),
  )
  return { account: { bank, holder, masked: maskAccount(account), registered: true } }
}
