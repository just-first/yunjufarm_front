import { read, write } from './storage.js'

export const ORDERS_KEY = 'yunju-orders'

export const readOrders = () => read(ORDERS_KEY, [])

// 주문 하나의 내용을 바꾸고(예: 취소·반품 신청) 바뀐 전체 목록을 돌려줍니다.
export const updateOrder = (id, patch) => {
  const next = readOrders().map((o) => (o.id === id ? { ...o, ...patch } : o))
  write(ORDERS_KEY, next)
  return next
}

// 주문 상태별로 고객이 할 수 있는 일
// - 입금 대기·결제 완료: 아직 보내기 전이라 바로 취소됩니다.
// - 배송 중·배송 완료: 받은 뒤라 반품 신청을 하고, 확인 후 처리됩니다.
export const CANCELABLE = ['입금 대기', '결제 완료']
export const RETURNABLE = ['배송 중', '배송 완료']
export const CLAIM_STATUSES = ['취소 완료', '반품 신청', '반품 완료']
