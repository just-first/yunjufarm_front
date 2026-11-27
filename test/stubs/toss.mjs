// src/lib/payments/toss.js 가짜. 시험이 globalThis.__toss = { confirm, get, cancel }로 토스 응답을 정합니다.
export class TossError extends Error {
  constructor(message, { code, status } = {}) {
    super(message)
    this.code = code
    this.status = status
  }
}
const t = () => globalThis.__toss ?? {}
export const tossConfigured = () => true
export const confirmPayment = async (args) => t().confirm(args)
export const getPayment = async (key) => t().get?.(key) ?? null
export const cancelPayment = async (key, opts) => t().cancel?.(key, opts)
export const toMethod = () => null
export const toPaymentStatus = (status) =>
  ({ DONE: 'paid', CANCELED: 'cancelled', PARTIAL_CANCELED: 'partial_cancelled', WAITING_FOR_DEPOSIT: 'ready' })[status] ?? 'failed'
