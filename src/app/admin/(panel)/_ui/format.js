// 관리자 화면 공통 표시 형식

export const won = (n) => (n == null ? '-' : `${Number(n).toLocaleString('ko-KR')}원`)

export const num = (n) => (n == null ? '-' : Number(n).toLocaleString('ko-KR'))

export const pct = (n) => (n == null ? '-' : `${n}%`)

// 검색어가 객체의 지정한 필드 중 하나에 들어 있는지 (대소문자 무시)
export const matches = (item, query, fields) => {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return fields.some((f) => String(item[f] ?? '').toLowerCase().includes(q))
}

// 상태값 → 화면 표시 이름 · 색
// tone: green(정상) · orange(확인 필요) · red(문제) · gray(종료·비활성) · blue(진행 중)
export const STATUS = {
  seller: {
    pending: ['승인 대기', 'orange'],
    active: ['운영 중', 'green'],
    suspended: ['정지', 'red'],
    rejected: ['반려', 'gray'],
  },
  product: {
    active: ['판매 중', 'green'],
    soldout: ['품절', 'orange'],
    hidden: ['숨김', 'gray'],
    draft: ['작성 중', 'gray'],
  },
  report: {
    pending: ['처리 대기', 'orange'],
    resolved: ['처리 완료', 'green'],
    dismissed: ['기각', 'gray'],
  },
  order: {
    pending: ['결제 대기', 'gray'],
    paid: ['결제 완료', 'blue'],
    preparing: ['배송 준비', 'blue'],
    shipping: ['배송 중', 'blue'],
    delivered: ['배송 완료', 'green'],
    confirmed: ['구매 확정', 'green'],
    refund_requested: ['환불 요청', 'orange'],
    disputed: ['분쟁', 'red'],
    refunded: ['환불 완료', 'gray'],
    cancelled: ['취소', 'gray'],
  },
  payment: {
    ready: ['결제 대기', 'orange'],
    paid: ['결제 완료', 'green'],
    partial_cancelled: ['부분 취소', 'blue'],
    cancelled: ['전액 취소', 'gray'],
    failed: ['실패', 'red'],
  },
  settlement: {
    scheduled: ['지급 예정', 'blue'],
    paid: ['지급 완료', 'green'],
    held: ['보류', 'orange'],
  },
  inquiry: {
    waiting: ['답변 대기', 'orange'],
    answered: ['답변 완료', 'green'],
  },
  chat: {
    ok: ['정상', 'green'],
    failed: ['답변 실패', 'red'],
    unhelpful: ['도움 안 됨', 'orange'],
  },
  member: {
    active: ['정상', 'green'],
    dormant: ['휴면', 'gray'],
    withdrawn: ['탈퇴', 'gray'],
  },
}
