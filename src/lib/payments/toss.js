import 'server-only'

// 토스페이먼츠 결제 API (서버 전용). 시크릿 키는 TOSS_SECRET_KEY 환경 변수에만 둡니다.
// 테스트 키(test_gsk_…)면 실제 돈이 나가지 않습니다. 문서: docs/toss-payment.md
//
//   confirmPayment({ paymentKey, orderId, amount })   결제 승인
//   getPayment(paymentKey)                             결제 조회 (웹훅이 온 뒤 실제 상태 확인)
//   cancelPayment(paymentKey, { reason, amount })      전액·부분 취소 (amount 없으면 전액)

const API = 'https://api.tosspayments.com/v1/payments'

export class TossError extends Error {
  constructor(code, message, status) {
    super(message)
    this.code = code
    this.status = status
  }
}

export const tossConfigured = () => Boolean(process.env.TOSS_SECRET_KEY)

async function call(path, { method = 'GET', body, idempotencyKey } = {}) {
  const key = process.env.TOSS_SECRET_KEY
  if (!key) throw new TossError('NO_SECRET_KEY', '결제 설정(TOSS_SECRET_KEY)이 없습니다.', 500)
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    ...(body && { body: JSON.stringify(body) }),
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new TossError(data.code ?? 'UNKNOWN', data.message ?? '결제 서버 응답을 읽지 못했습니다.', res.status)
  return data
}

export const confirmPayment = ({ paymentKey, orderId, amount }) =>
  call('/confirm', { method: 'POST', body: { paymentKey, orderId, amount }, idempotencyKey: `confirm-${paymentKey}` })

export const getPayment = (paymentKey) => call(`/${encodeURIComponent(paymentKey)}`)

export const cancelPayment = (paymentKey, { reason, amount, idempotencyKey }) =>
  call(`/${encodeURIComponent(paymentKey)}/cancel`, {
    method: 'POST',
    body: { cancelReason: reason.slice(0, 200), ...(amount != null && { cancelAmount: amount }) },
    idempotencyKey,
  })

// 토스 결제수단 이름 → DB payment_method. 상품권 등 enum에 없는 수단은 null(원문은 raw에 남습니다)
const METHODS = { 카드: 'card', 계좌이체: 'transfer', 가상계좌: 'vbank', 간편결제: 'easy', 휴대폰: 'mobile' }
export const toMethod = (name) => METHODS[name] ?? null

// 토스 결제 상태 → DB payment_status
export const toPaymentStatus = (status) =>
  ({
    DONE: 'paid',
    CANCELED: 'cancelled',
    PARTIAL_CANCELED: 'partial_cancelled',
    WAITING_FOR_DEPOSIT: 'ready',
    READY: 'ready',
    IN_PROGRESS: 'ready',
    ABORTED: 'failed',
    EXPIRED: 'failed',
  })[status] ?? 'failed'
