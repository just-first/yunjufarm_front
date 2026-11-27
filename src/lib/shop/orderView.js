// 주문 묶음(order_groups) 하나를 구매자 화면(마이페이지·주문 완료)이 쓰는 모양으로 바꿉니다.
// 브라우저와 서버 어디서나 씁니다. DB 상태값은 영어(orders.status), 화면은 한국어입니다.
//
// 한 주문 묶음은 판매자마다 주문(orders)이 나뉘어 있어서, 묶음 상태는 '가장 덜 진행된' 판매자 주문을 따릅니다.
// (예: 한 곳은 배송 중, 한 곳은 준비 중이면 '상품 준비 중')

const PROGRESS = ['pending', 'paid', 'preparing', 'shipping', 'delivered', 'confirmed']

const LABEL = {
  pending: '입금 대기',
  paid: '결제 완료',
  preparing: '상품 준비 중',
  shipping: '배송 중',
  delivered: '배송 완료',
  confirmed: '구매 확정',
  refund_requested: '반품 신청',
  disputed: '반품 신청',
  cancelled: '취소 완료',
}

export const METHOD_LABEL = { card: '카드', transfer: '계좌이체', vbank: '가상계좌', easy: '간편결제', mobile: '휴대폰' }

// 토스 은행 코드 → 이름 (가상계좌 안내용). 목록에 없으면 코드를 그대로 보여 줍니다.
const BANKS = {
  '02': '산업', '03': '기업', '06': '국민', '07': '수협', '11': '농협', '12': '지역농협', '20': '우리', '23': 'SC제일',
  '27': '씨티', '31': '대구', '32': '부산', '34': '광주', '35': '제주', '37': '전북', '39': '경남', '45': '새마을금고',
  '48': '신협', '50': '저축은행', '64': '산림조합', '71': '우체국', '81': '하나', '88': '신한', '89': '케이뱅크',
  '90': '카카오뱅크', '92': '토스뱅크',
}
export const bankName = (code) => BANKS[code] ?? code

/** 결제 중 지금 유효한 것(취소·실패가 아닌 마지막 결제). 없으면 마지막 결제 */
export const currentPayment = (payments = []) => {
  const sorted = [...payments].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  return sorted.find((p) => p.status !== 'failed') ?? sorted[0] ?? null
}

export function groupStatus(orders, payment) {
  const statuses = orders.map((o) => o.status)
  if (statuses.length && statuses.every((s) => s === 'cancelled')) return 'cancelled'
  if (statuses.some((s) => s === 'refund_requested' || s === 'disputed')) return 'refund_requested'
  const live = statuses.filter((s) => s !== 'cancelled')
  const least = PROGRESS.find((s) => live.includes(s)) ?? 'pending'
  if (least === 'pending' && payment?.status === 'paid') return 'paid'
  return least
}

/**
 * @param {object} g order_groups 행 + orders(+order_items, shipments) + payments
 * @param {Record<string,string>} sellerNames seller_id → 상호
 */
export function toBuyerOrder(g, sellerNames = {}) {
  const payment = currentPayment(g.payments)
  const status = groupStatus(g.orders, payment)
  const raw = payment?.raw ?? {}
  const vbank = raw.virtualAccount
  const cancels = raw.cancels ?? []
  const lastCancel = cancels[cancels.length - 1]
  const addr = g.address_snapshot ?? {}
  const subtotal = g.orders.reduce((sum, o) => sum + o.amount, 0)
  const returns = g.orders.flatMap((o) => o.refunds ?? []).filter((r) => r.kind === 'refund' || r.kind === 'exchange')
  const lastReturn = returns.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]

  return {
    id: g.id,
    createdAt: g.ordered_at,
    paidAt: payment?.paid_at ?? null,
    statusCode: status,
    status: LABEL[status] ?? status,
    items: g.orders.flatMap((o) =>
      (o.order_items ?? []).map((it) => ({
        id: it.id,
        productId: it.products?.slug ?? null,
        name: it.product_name,
        option: it.option_label,
        qty: it.qty,
        unitPrice: it.unit_price,
        total: it.unit_price * it.qty,
        farmer: sellerNames[o.seller_id] ?? null,
        status: LABEL[o.status] ?? o.status,
      })),
    ),
    shipments: g.orders.flatMap((o) =>
      (o.shipments ?? [])
        .filter((s) => s.tracking_no)
        .map((s) => ({ seller: sellerNames[o.seller_id] ?? null, carrier: s.carrier, trackingNo: s.tracking_no })),
    ),
    subtotal,
    shipping: g.total_shipping_fee,
    total: g.total_amount,
    payment: payment && {
      method: METHOD_LABEL[payment.method] ?? raw.method ?? '-',
      status: payment.status,
      receiptUrl: payment.receipt_url,
      easyPay: raw.easyPay?.provider ?? null,
      card: raw.card ? `${raw.card.issuerCode ?? ''} ${raw.card.number ?? ''}`.trim() : null,
      balance: payment.balance_amount,
    },
    // 가상계좌 입금 안내 (입금 전에만)
    vbank:
      vbank && payment?.status === 'ready'
        ? { bank: bankName(vbank.bankCode), account: vbank.accountNumber, holder: vbank.customerName, dueDate: vbank.dueDate }
        : null,
    receiver: {
      name: addr.recipient ?? '',
      phone: addr.phone ?? '',
      address: [addr.address1, addr.address2].filter(Boolean).join(' '),
      memo: addr.memo ?? '',
    },
    claim: lastReturn
      ? {
          kind: 'return',
          label: lastReturn.kind === 'exchange' ? '교환' : '반품',
          reason: lastReturn.reason ?? '반품 신청',
          at: lastReturn.created_at,
          result: lastReturn.status,
          resultNote: lastReturn.reject_reason ?? null,
          returnCarrier: lastReturn.return_carrier ?? null,
          returnTrackingNo: lastReturn.return_tracking_no ?? null,
        }
      : lastCancel
        ? { kind: 'cancel', reason: lastCancel.cancelReason, at: lastCancel.canceledAt }
        : null,
  }
}
